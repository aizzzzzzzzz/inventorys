<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Ingredient;
use App\Models\IngredientStock;
use App\Models\InventoryPool;
use App\Models\InventoryTransaction;
use App\Models\Item;
use App\Models\StockCountBatch;
use App\Models\StockCountBatchItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class InventoryController extends Controller
{
    /**
     * Display inventory management page
     */
    public function index(Request $request)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $ingredients = $this->serializedIngredients($poolCode, true);
        $items = Item::with('category', 'ingredients')->orderBy('name')->get();

        $itemsNeedingRecipe = Item::whereDoesntHave('ingredients')->count();
        $lowStockIngredients = collect($ingredients)
            ->filter(fn ($ing) => (float) $ing['quantity'] <= (float) $ing['min_stock'])
            ->count();

        return Inertia::render('Admin/Inventory/Index', [
            'ingredients' => $ingredients,
            'items' => $items,
            'activePool' => $poolCode,
            'availablePools' => $this->availablePoolsForUser($request),
            'stats' => [
                'total_ingredients' => count($ingredients),
                'total_items_with_recipe' => Item::has('ingredients')->count(),
                'items_needing_recipe' => $itemsNeedingRecipe,
                'low_stock_ingredients' => $lowStockIngredients,
            ],
        ]);
    }

    /**
     * Get ingredients for dropdown (API)
     */
    public function getIngredients(Request $request)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $ingredients = $this->serializedIngredients($poolCode, false);

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'available_pools' => $this->availablePoolsForUser($request),
            'ingredients' => $ingredients,
        ]);
    }

    /**
     * Lightweight stats endpoint used by the Inventory page refresh cycle.
     */
    public function getStats(Request $request)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $ingredients = $this->serializedIngredients($poolCode, false);

        $stats = [
            'total_ingredients' => count($ingredients),
            'total_items_with_recipe' => Item::has('ingredients')->count(),
            'items_needing_recipe' => Item::whereDoesntHave('ingredients')->count(),
            'low_stock_ingredients' => collect($ingredients)
                ->filter(fn ($ing) => (float) $ing['quantity'] <= (float) $ing['min_stock'])
                ->count(),
        ];

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'stats' => $stats,
        ]);
    }

    /**
     * Get items with their recipes (API)
     */
    public function getItemsWithRecipes(Request $request)
    {
        $poolCode = $this->resolvePoolFromRequest($request);

        $items = Item::with(['category', 'ingredients' => function ($query) {
            $query->orderBy('name');
        }])->orderBy('name')->get();

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'items' => $items,
        ]);
    }

    /**
     * Get recipe for a specific item
     */
    public function getItemRecipe(Request $request, Item $item)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $item->load(['category', 'ingredients' => function ($query) {
            $query->orderBy('name');
        }]);

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'item' => $item,
        ]);
    }

    /**
     * Save recipe for an item
     */
    public function saveRecipe(Request $request, Item $item)
    {
        try {
            DB::beginTransaction();

            $validated = $request->validate([
                'ingredients' => 'required|array',
                'ingredients.*.id' => 'required|exists:ingredients,id',
                'ingredients.*.quantity_required' => 'required|numeric|min:0.001',
                'ingredients.*.unit' => 'nullable|string|max:20',
                'ingredients.*.notes' => 'nullable|string|max:255',
                'ingredients.*.is_main' => 'nullable|boolean',
            ]);

            // Pre-load ingredient stock units so we can always persist a pivot unit.
            // A null pivot unit causes the PosController to assume quantities are
            // already in stock units, which silently breaks g/kg conversion and
            // leads to massive over-deduction on order placement.
            $ingredientUnits = Ingredient::whereIn('id', array_column($validated['ingredients'], 'id'))
                ->pluck('unit', 'id');

            $syncData = [];
            foreach ($validated['ingredients'] as $ingredient) {
                $syncData[$ingredient['id']] = [
                    'quantity_required' => $ingredient['quantity_required'],
                    // Always store the unit — fall back to the ingredient's own stock
                    // unit when the caller omits it (means no conversion needed).
                    'unit' => $ingredient['unit'] ?? $ingredientUnits[$ingredient['id']] ?? null,
                    'notes' => $ingredient['notes'] ?? null,
                    'is_main' => (bool) ($ingredient['is_main'] ?? false),
                ];
            }

            $item->ingredients()->sync($syncData);
            $item->update(['has_recipe' => true]);
            DB::commit();

            $item->load(['category', 'ingredients']);

            return response()->json([
                'success' => true,
                'message' => 'Recipe saved successfully!',
                'item' => $item,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to save recipe: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to save recipe: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Check if item can be made with current inventory
     */
    public function checkAvailability(Request $request, Item $item)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $quantity = (float) $request->get('quantity', 1);
        $item->load('ingredients.stocks.pool');

        $insufficientIngredients = [];

        foreach ($item->ingredients as $ingredient) {
            $requiredRaw  = (float) $ingredient->pivot->quantity_required * $quantity;
            $stockUnit    = (string) ($ingredient->unit ?? '');
            // If pivot unit is empty, the quantity was entered in stock units already — no conversion needed
            $pivotUnit    = trim((string) ($ingredient->pivot->unit ?? ''));
            $requiredUnit = $pivotUnit !== '' ? $pivotUnit : $stockUnit;
            $piecesPerBox = ($ingredient->pieces_per_box > 0) ? (int) $ingredient->pieces_per_box : null;
            $required     = $this->convertQuantity($requiredRaw, $requiredUnit, $stockUnit, $piecesPerBox) ?? $requiredRaw;
            $available = $this->availableQuantityForIngredient($ingredient, $poolCode);

            if ($available < $required) {
                $insufficientIngredients[] = [
                    'name' => $ingredient->name,
                    'required' => $required,
                    'available' => $available,
                    'unit' => $stockUnit,
                    'pool' => $poolCode,
                ];
            }
        }

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'available' => count($insufficientIngredients) === 0,
            'insufficient_ingredients' => $insufficientIngredients,
            'missing_ingredients' => [],
        ]);
    }

    /**
     * Bulk update ingredient stock
     */
    public function updateStock(Request $request)
    {
        try {
            DB::beginTransaction();

            $poolCode = $this->resolvePoolFromRequest($request);
            $validated = $request->validate([
                'or_number' => 'required|string|max:64',
                'count_date' => 'required|date',
                'notes' => 'nullable|string|max:1000',
                'ingredients' => 'required|array',
                'ingredients.*.id' => 'required|exists:ingredients,id',
                'ingredients.*.quantity' => 'required|numeric|min:0',
                'ingredients.*.notes' => 'nullable|string',
            ]);

            $batch = StockCountBatch::create([
                'inventory_pool_code' => $poolCode,
                'or_number' => trim((string) $validated['or_number']),
                'count_date' => $validated['count_date'],
                'user_id' => auth()->id(),
                'notes' => $validated['notes'] ?? null,
            ]);

            foreach ($validated['ingredients'] as $data) {
                $ingredient = Ingredient::findOrFail($data['id']);
                $stock = $this->findOrCreateStock($ingredient->id, $poolCode);
                $oldQuantity = (float) $stock->quantity;
                $newQuantity = (float) $data['quantity'];
                $delta = $newQuantity - $oldQuantity;

                $stock->quantity = $newQuantity;
                $stock->save();

                StockCountBatchItem::create([
                    'stock_count_batch_id' => $batch->id,
                    'ingredient_id' => $ingredient->id,
                    'current_stock' => $oldQuantity,
                    'actual_counted_stock' => $newQuantity,
                    'variance' => $delta,
                ]);

                if (abs($delta) > 0) {
                    $meta = ['source' => 'updateStock'];
                    $meta['stock_count_batch_id'] = $batch->id;
                    $meta['or_number'] = $batch->or_number;
                    $meta['count_date'] = $batch->count_date?->toDateString();

                    $this->logInventoryTransaction(
                        $ingredient->id,
                        $stock->inventory_pool_id,
                        $delta,
                        'manual_adjustment',
                        null,
                        null,
                        $data['notes'] ?? ($validated['notes'] ?? null),
                        $meta
                    );
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Stock updated successfully!',
                'pool' => $poolCode,
                'stock_count_batch_id' => $batch?->id,
                'ingredients' => $this->serializedIngredients($poolCode, false),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to update stock: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to update stock: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Get low stock alerts
     */
    public function getLowStockAlerts(Request $request)
    {
        $poolCode = $this->resolvePoolFromRequest($request);
        $ingredients = collect($this->serializedIngredients($poolCode, false));

        $lowStock = $ingredients
            ->filter(fn ($ing) => (float) $ing['quantity'] <= (float) $ing['min_stock'])
            ->sortBy(function ($ing) {
                $minStock = max((float) $ing['min_stock'], 0.001);
                return (float) $ing['quantity'] / $minStock;
            })
            ->values();

        $outOfStock = $ingredients
            ->filter(fn ($ing) => (float) $ing['quantity'] <= 0)
            ->values();

        return response()->json([
            'success' => true,
            'pool' => $poolCode,
            'low_stock' => $lowStock,
            'out_of_stock' => $outOfStock,
            'total_alerts' => $lowStock->count() + $outOfStock->count(),
        ]);
    }

    /**
     * Migrate existing items to use ingredients
     */
    public function migrateItems(Request $request)
    {
        try {
            DB::beginTransaction();

            $items = Item::whereDoesntHave('ingredients')->get();
            $migrated = 0;
            $skipped = 0;

            foreach ($items as $item) {
                // Access the raw column value, not the Eloquent relationship
                $rawIngredients = $item->getRawOriginal('ingredient_list')
                    ?? $item->getAttributes()['ingredient_list']
                    ?? null;

                if (!empty($rawIngredients) && is_string($rawIngredients)) {
                    $ingredientsList = explode(',', $rawIngredients);

                    foreach ($ingredientsList as $ingredientName) {
                        $ingredientName = trim($ingredientName);
                        if ($ingredientName === '') continue;
                        $ingredient = Ingredient::where('name', 'LIKE', "%{$ingredientName}%")->first();

                        if ($ingredient) {
                            $item->ingredients()->attach($ingredient->id, [
                                'quantity_required' => 1,
                                'notes' => 'Auto-migrated from old data',
                            ]);
                        }
                    }

                    $migrated++;
                } else {
                    $skipped++;
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => "Migration complete! {$migrated} items migrated, {$skipped} skipped.",
                'migrated' => $migrated,
                'skipped' => $skipped,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Migration failed: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Migration failed: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Store a new ingredient
     */
    public function storeIngredient(Request $request)
    {
        try {
            $poolCode = $this->resolvePoolFromRequest($request);
            $validated = $request->validate([
                'name' => 'required|string|max:255|unique:ingredients,name',
                'unit' => 'required|string|max:50',
                'pieces_per_box' => 'nullable|integer|min:1',
                'is_dry' => 'nullable|boolean',
                'quantity' => 'required|numeric|min:0',
                'min_stock' => 'nullable|numeric|min:0',
                'cost_per_unit' => 'nullable|numeric|min:0',
            ]);

            DB::beginTransaction();

            $unit = $this->sanitizeStockUnit($validated['unit']);
            $isDry = array_key_exists('is_dry', $validated)
                ? (bool) $validated['is_dry']
                : $this->isDryStockUnit($unit);
            $quantity = (float) $validated['quantity'];
            $minStock = (float) ($validated['min_stock'] ?? 0);
            $costPerUnit = (float) ($validated['cost_per_unit'] ?? 0);

            $ingredient = Ingredient::create([
                'name' => $validated['name'],
                'unit' => $unit,
                'pieces_per_box' => $validated['pieces_per_box'] ?? null,
                'is_dry' => $isDry,
                'quantity' => 0,
                'min_stock' => 0,
                'cost_per_unit' => $costPerUnit,
            ]);

            $this->initializeStocksForIngredient($ingredient->id, $quantity, $minStock, $costPerUnit, $poolCode);
            DB::commit();

            $serialized = collect($this->serializedIngredients($poolCode, false))
                ->firstWhere('id', $ingredient->id);

            return response()->json([
                'success' => true,
                'message' => 'Ingredient added successfully!',
                'pool' => $poolCode,
                'ingredient' => $serialized,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to create ingredient: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to add ingredient: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Update an existing ingredient
     */
    public function updateIngredient(Request $request, Ingredient $ingredient)
    {
        try {
            $poolCode = $this->resolvePoolFromRequest($request);
            $validated = $request->validate([
                'name' => 'required|string|max:255|unique:ingredients,name,' . $ingredient->id,
                'unit' => 'required|string|max:50',
                'pieces_per_box' => 'nullable|integer|min:1',
                'is_dry' => 'nullable|boolean',
                'quantity' => 'required|numeric|min:0',
                'total_price' => 'nullable|numeric|min:0',
                'min_stock' => 'nullable|numeric|min:0',
                'cost_per_unit' => 'nullable|numeric|min:0',
            ]);

            DB::beginTransaction();
            $unit = $this->sanitizeStockUnit($validated['unit']);
            $isDry = array_key_exists('is_dry', $validated)
                ? (bool) $validated['is_dry']
                : $this->isDryStockUnit($unit);
            $stock = $this->findOrCreateStock($ingredient->id, $poolCode, true);
            
            // Handle cost calculation: if total_price is provided, use it to calculate cost_per_unit
            $costPerUnit = 0;
            if (array_key_exists('total_price', $validated) && $validated['total_price'] !== null) {
                $totalPrice = (float) $validated['total_price'];
                $quantity = (float) $validated['quantity'];
                if ($quantity > 0) {
                    $costPerUnit = round($totalPrice / $quantity, 4);
                }
            } else {
                $costPerUnit = array_key_exists('cost_per_unit', $validated)
                    ? (float) $validated['cost_per_unit']
                    : (float) ($stock->cost_per_unit ?? $ingredient->cost_per_unit ?? 0);
            }
            
            $minStock = array_key_exists('min_stock', $validated)
                ? (float) $validated['min_stock']
                : (float) ($stock->min_stock ?? 0);
            
            $ingredientData = [
                'name' => $validated['name'],
                'unit' => $unit,
                'is_dry' => $isDry,
                'cost_per_unit' => $costPerUnit,
            ];

            if (array_key_exists('total_price', $validated)) {
                $ingredientData['total_price'] = $validated['total_price'];
            }

            if (array_key_exists('pieces_per_box', $validated)) {
                $ingredientData['pieces_per_box'] = $validated['pieces_per_box'];
            }

            $ingredient->update($ingredientData);
            $oldQuantity = (float) $stock->quantity;
            $newQuantity = (float) $validated['quantity'];
            $delta = $newQuantity - $oldQuantity;

            $stock->update([
                'quantity' => $newQuantity,
                'min_stock' => $minStock,
                'cost_per_unit' => $costPerUnit,
            ]);

            if (abs($delta) > 0) {
                $this->logInventoryTransaction(
                    $ingredient->id,
                    $stock->inventory_pool_id,
                    $delta,
                    'manual_adjustment',
                    null,
                    null,
                    null,
                    ['source' => 'updateIngredient']
                );
            }

            // Recalculate COGS for affected menu items
            $affectedItems = $this->recalculateAffectedItemCogs($ingredient);

            DB::commit();

            $serialized = collect($this->serializedIngredients($poolCode, false))
                ->firstWhere('id', $ingredient->id);

            return response()->json([
                'success' => true,
                'message' => 'Ingredient updated successfully! ' . ($affectedItems > 0 ? "Recalculated COGS for {$affectedItems} menu items." : ''),
                'pool' => $poolCode,
                'ingredient' => $serialized,
                'affected_items_count' => $affectedItems,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to update ingredient: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to update ingredient: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Recalculate COGS for all menu items affected by an ingredient price change
     */
    private function recalculateAffectedItemCogs(Ingredient $ingredient): int
    {
        $calculator = new \App\Services\CogsCalculator();
        $result = $calculator->recalculateAffectedItems($ingredient);
        
        Log::info('COGS recalculated for ingredient change', [
            'ingredient_id' => $ingredient->id,
            'ingredient_name' => $ingredient->name,
            'affected_items' => $result['affected_items'],
        ]);
        
        return $result['affected_items_count'];
    }

    /**
     * Delete an ingredient
     */
    public function deleteIngredient(Request $request, Ingredient $ingredient)
    {
        try {
            $this->resolvePoolFromRequest($request);
            $role = strtolower((string) optional($request->user())->role);
            if (!in_array($role, ['admin', 'manager'], true)) {
                abort(403, 'Only admin accounts can delete ingredients.');
            }

            $ingredientName = $ingredient->name;
            
            // Detach from all items first
            $ingredient->items()->detach();
            
            // Delete associated stock records
            $ingredient->stocks()->delete();
            
            // Delete the ingredient
            $ingredient->delete();

            Log::info('Ingredient deleted', [
                'name' => $ingredientName,
                'user' => auth()->id(),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Ingredient deleted successfully!',
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to delete ingredient: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to delete ingredient: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Bulk update ingredient stock
     */
    public function bulkUpdateStock(Request $request)
    {
        try {
            DB::beginTransaction();

            $poolCode = $this->resolvePoolFromRequest($request);
            $validated = $request->validate([
                'or_number' => 'required|string|max:64',
                'count_date' => 'required|date',
                'notes' => 'nullable|string|max:1000',
                'updates' => 'required|array',
                'updates.*.id' => 'required|exists:ingredients,id',
                'updates.*.quantity' => 'required|numeric|min:0',
            ]);

            $batch = StockCountBatch::create([
                'inventory_pool_code' => $poolCode,
                'or_number' => trim((string) $validated['or_number']),
                'count_date' => $validated['count_date'],
                'user_id' => auth()->id(),
                'notes' => $validated['notes'] ?? null,
            ]);

            foreach ($validated['updates'] as $update) {
                $stock = $this->findOrCreateStock((int) $update['id'], $poolCode, true);
                $currentStock = (float) $stock->quantity;
                $actualCountedStock = (float) $update['quantity'];
                $delta = $actualCountedStock - $currentStock;

                $stock->quantity = $actualCountedStock;
                $stock->save();

                StockCountBatchItem::create([
                    'stock_count_batch_id' => $batch->id,
                    'ingredient_id' => (int) $update['id'],
                    'current_stock' => $currentStock,
                    'actual_counted_stock' => $actualCountedStock,
                    'variance' => $delta,
                ]);

                if (abs($delta) > 0) {
                    $this->logInventoryTransaction(
                        (int) $update['id'],
                        $stock->inventory_pool_id,
                        $delta,
                        'manual_adjustment',
                        null,
                        null,
                        'Stock count adjustment',
                        [
                            'source' => 'bulkUpdateStock',
                            'stock_count_batch_id' => $batch->id,
                            'or_number' => $batch->or_number,
                            'count_date' => $batch->count_date?->toDateString(),
                        ]
                    );
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Stock updated successfully!',
                'pool' => $poolCode,
                'stock_count_batch_id' => $batch->id,
                'ingredients' => $this->serializedIngredients($poolCode, false),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to bulk update stock: ' . $e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to update stock: ' . $e->getMessage(),
            ], 500);
        }
    }

    private function availablePoolsForUser(Request $request): array
    {
        $role = strtolower((string) optional($request->user())->role);

        if (in_array($role, ['admin', 'manager'], true)) {
            return [InventoryPool::RESTO, InventoryPool::KITCHEN];
        }

        if ($role === 'kitchen') {
            return [InventoryPool::KITCHEN];
        }

        if ($role === 'kitchen_resto') {
            return [InventoryPool::RESTO];
        }

        return [InventoryPool::RESTO];
    }

    private function resolvePoolFromRequest(Request $request): string
    {
        $allowedPools = $this->availablePoolsForUser($request);
        $requested = strtolower(trim((string) (
            $request->get('pool')
            ?? $request->get('inventory_pool_code')
            ?? ''
        )));

        if ($requested === 'combined') {
            $requested = '';
        }

        if ($requested !== '' && in_array($requested, $allowedPools, true)) {
            return $requested;
        }

        return $allowedPools[0] ?? InventoryPool::RESTO;
    }

    private function serializedIngredients(string $poolCode, bool $withItems): array
    {
        $latestCountRows = DB::table('stock_count_batch_items as sbi')
            ->join('stock_count_batches as scb', 'scb.id', '=', 'sbi.stock_count_batch_id')
            ->joinSub(
                DB::table('stock_count_batch_items as li')
                    ->join('stock_count_batches as lb', 'lb.id', '=', 'li.stock_count_batch_id')
                    ->where('lb.inventory_pool_code', $poolCode)
                    ->select('li.ingredient_id', DB::raw('MAX(li.id) as latest_item_id'))
                    ->groupBy('li.ingredient_id'),
                'latest',
                function ($join) {
                    $join->on('latest.latest_item_id', '=', 'sbi.id');
                }
            )
            ->where('scb.inventory_pool_code', $poolCode)
            ->select([
                'sbi.ingredient_id',
                'scb.or_number',
                'scb.count_date',
                'sbi.stock_count_batch_id',
                'scb.created_at as counted_at',
            ])
            ->get()
            ->keyBy('ingredient_id');

        $ingredients = Ingredient::query()
            ->when($withItems, fn ($query) => $query->with('items'))
            ->with(['stocks.pool'])
            ->orderBy('name')
            ->get();

        return $ingredients->map(function (Ingredient $ingredient) use ($poolCode, $latestCountRows) {
            $stocks = $ingredient->stocks;
            $stock = $stocks->first(fn ($s) => optional($s->pool)->code === $poolCode);
            $latestCount = $latestCountRows->get($ingredient->id);

            $quantity = (float) optional($stock)->quantity;
            $minStock = (float) optional($stock)->min_stock;
            $costPerUnit = (float) (optional($stock)->cost_per_unit ?? $ingredient->cost_per_unit);

            return [
                'id' => $ingredient->id,
                'name' => $ingredient->name,
                'unit' => $ingredient->unit,
                'is_dry' => (bool) $ingredient->is_dry,
                'quantity' => $quantity,
                'min_stock' => $minStock,
                'cost_per_unit' => $costPerUnit,
                'pieces_per_box' => $ingredient->pieces_per_box,
                'last_or_number' => optional($latestCount)->or_number,
                'last_count_date' => optional($latestCount)->count_date,
                'last_stock_count_batch_id' => optional($latestCount)->stock_count_batch_id,
                'last_counted_at' => optional($latestCount)->counted_at,
                'pool' => $poolCode,
            ];
        })
        // REMOVED THE FILTER - Now shows ALL ingredients including those with zero quantity and zero min_stock
        ->values()->all();
    }

    private function availableQuantityForIngredient(Ingredient $ingredient, string $poolCode): float
    {
        return (float) optional(
            $ingredient->stocks->first(fn ($stock) => optional($stock->pool)->code === $poolCode)
        )->quantity;
    }

    private function convertQuantity(float $quantity, ?string $fromUnit, ?string $toUnit, ?int $piecesPerBox = null): ?float
    {
        $from = $this->normalizeUnit($fromUnit);
        $to = $this->normalizeUnit($toUnit);

        if ($from === '' || $to === '' || $from === $to) {
            return $quantity;
        }

        if ($from === 'g' && $to === 'kg') {
            return $quantity / 1000;
        }

        if ($from === 'kg' && $to === 'g') {
            return $quantity * 1000;
        }

        if ($from === 'ml' && $to === 'l') {
            return $quantity / 1000;
        }

        if ($from === 'l' && $to === 'ml') {
            return $quantity * 1000;
        }

        if ($from === 'piece' && ($to === 'box' || $to === 'pack') && $piecesPerBox && $piecesPerBox > 0) {
            return $quantity / $piecesPerBox;
        }

        if (($from === 'box' || $from === 'pack') && $to === 'piece' && $piecesPerBox && $piecesPerBox > 0) {
            return $quantity * $piecesPerBox;
        }

        return null;
    }

    private function normalizeUnit(?string $unit): string
    {
        $normalized = strtolower(trim((string) $unit));

        return match ($normalized) {
            'gram', 'grams', 'gm', 'gms' => 'g',
            'kilogram', 'kilograms', 'kgs' => 'kg',
            'liter', 'litre', 'liters', 'litres', 'ltr', 'ltrs' => 'l',
            'milliliter', 'millilitre', 'milliliters', 'millilitres', 'mls' => 'ml',
            'pcs', 'pc', 'pieces' => 'piece',
            'box', 'boxes' => 'box',
            'pack', 'packs' => 'pack',
            default => $normalized,
        };
    }

    private function findOrCreateStock(int $ingredientId, string $poolCode, bool $lockForUpdate = false): IngredientStock
    {
        $poolId = InventoryPool::where('code', $poolCode)->value('id')
            ?? InventoryPool::where('code', InventoryPool::RESTO)->value('id')
            ?? InventoryPool::query()->value('id');

        $query = IngredientStock::where('ingredient_id', $ingredientId)
            ->where('inventory_pool_id', $poolId);

        if ($lockForUpdate) {
            $query->lockForUpdate();
        }

        $stock = $query->first();
        if ($stock) {
            return $stock;
        }

        return IngredientStock::create([
            'ingredient_id' => $ingredientId,
            'inventory_pool_id' => $poolId,
            'quantity' => 0,
            'min_stock' => 0,
            'cost_per_unit' => 0,
        ]);
    }

    private function initializeStocksForIngredient(
        int $ingredientId,
        float $quantity,
        float $minStock,
        float $cost,
        string $targetPoolCode
    ): void
    {
        $sharedPool = InventoryPool::where('code', $targetPoolCode)->first()
            ?? InventoryPool::where('code', InventoryPool::RESTO)->first()
            ?? InventoryPool::first();

        if (!$sharedPool) return;

        $stock = IngredientStock::create([
            'ingredient_id' => $ingredientId,
            'inventory_pool_id' => $sharedPool->id,
            'quantity' => $quantity,
            'min_stock' => $minStock,
            'cost_per_unit' => $cost,
        ]);

        if ($quantity > 0) {
            $this->logInventoryTransaction(
                $ingredientId,
                $stock->inventory_pool_id,
                $quantity,
                'manual_adjustment',
                null,
                null,
                'Initial stock on ingredient creation',
                ['source' => 'storeIngredient']
            );
        }
    }

    private function sanitizeStockUnit(?string $unit): string
    {
        $normalized = strtolower(trim((string) $unit));

        return match ($normalized) {
            'kilogram', 'kilograms', 'kgs' => 'kg',
            'gram', 'grams', 'gm', 'gms' => 'g',
            'liter', 'litre', 'liters', 'litres', 'ltr', 'ltrs' => 'l',
            'milliliter', 'millilitre', 'milliliters', 'millilitres', 'mls' => 'ml',
            'pack' => 'box',
            'pc', 'piece', 'pieces' => 'pcs',
            default => $normalized,
        };
    }

    private function isDryStockUnit(string $unit): bool
    {
        return !in_array(strtolower(trim($unit)), ['ml', 'l'], true);
    }

    private function logInventoryTransaction(
        int $ingredientId,
        int $poolId,
        float $delta,
        string $reason,
        ?string $referenceType = null,
        ?int $referenceId = null,
        ?string $notes = null,
        array $meta = []
    ): void {
        InventoryTransaction::create([
            'ingredient_id' => $ingredientId,
            'inventory_pool_id' => $poolId,
            'quantity_delta' => $delta,
            'reason' => $reason,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'user_id' => auth()->id(),
            'notes' => $notes,
            'meta' => $meta,
        ]);
    }
}
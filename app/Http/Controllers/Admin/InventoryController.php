<?php
// app/Http/Controllers/Admin/InventoryController.php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Ingredient;
use App\Models\IngredientStock;
use App\Models\InventoryPool;
use App\Models\InventoryTransaction;
use App\Models\Item;
use App\Models\PurchaseReceipt;
use App\Models\PurchaseReceiptItem;
use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class InventoryController extends Controller
{
    public function index(Request $request)
    {
        $ingredients = $this->getAllIngredientsWithStock();
        $items = Item::with('category')->orderBy('name')->get();
        $categories = Category::orderBy('name')->get();
        $recentReceipts = PurchaseReceipt::with(['items.ingredient', 'user', 'pool'])
            ->latest()
            ->limit(50)
            ->get();
        
        $lowStockAlerts = collect($ingredients)->filter(function($ing) {
            return $ing['current_stock'] <= $ing['min_stock'] && $ing['current_stock'] > 0;
        })->values();
        
        $outOfStockAlerts = collect($ingredients)->filter(function($ing) {
            return $ing['current_stock'] <= 0;
        })->values();
        
        return Inertia::render('Admin/Inventory', [
            'ingredients' => $ingredients,
            'items' => $items,
            'categories' => $categories,
            'recentReceipts' => $recentReceipts,
            'stats' => [
                'total_ingredients' => count($ingredients),
                'low_stock_count' => $lowStockAlerts->count(),
                'out_of_stock_count' => $outOfStockAlerts->count(),
                'total_value' => collect($ingredients)->sum('total_value'),
            ],
            'alerts' => [
                'low_stock' => $lowStockAlerts,
                'out_of_stock' => $outOfStockAlerts,
            ],
        ]);
    }
    
    public function getIngredients(Request $request)
    {
        $ingredients = $this->getAllIngredientsWithStock();
        
        return response()->json([
            'success' => true,
            'ingredients' => $ingredients,
        ]);
    }
    
    public function storeIngredient(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255|unique:ingredients,name',
            'unit' => 'required|string|max:50',
            'category_id' => 'nullable|exists:categories,id',
            'min_stock' => 'nullable|numeric|min:0',
            'quantity' => 'nullable|numeric|min:0',
            'cost_per_unit' => 'nullable|numeric|min:0',
            'pieces_per_box' => 'nullable|integer|min:0',
            'is_dry' => 'nullable|boolean',
            'total_price' => 'nullable|numeric|min:0',
        ]);
        
        try {
            DB::beginTransaction();
            
            $ingredient = Ingredient::create([
                'name' => $validated['name'],
                'unit' => $validated['unit'],
                'category_id' => $validated['category_id'] ?? null,
                'min_stock' => (float) ($validated['min_stock'] ?? 0),
                'pieces_per_box' => $validated['pieces_per_box'] ?? null,
                'is_dry' => $validated['is_dry'] ?? false,
            ]);
            
            // Create stock entries for both pools with 0 quantity initially
            $restoPool = InventoryPool::where('code', 'resto')->first();
            $kitchenPool = InventoryPool::where('code', 'kitchen')->first();
            
            if ($restoPool) {
                IngredientStock::create([
                    'ingredient_id' => $ingredient->id,
                    'inventory_pool_id' => $restoPool->id,
                    'quantity' => 0,
                    'cost_per_unit' => (float) ($validated['cost_per_unit'] ?? 0),
                ]);
            }
            
            if ($kitchenPool) {
                IngredientStock::create([
                    'ingredient_id' => $ingredient->id,
                    'inventory_pool_id' => $kitchenPool->id,
                    'quantity' => 0,
                    'cost_per_unit' => (float) ($validated['cost_per_unit'] ?? 0),
                ]);
            }
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => 'Ingredient added successfully',
                'ingredient' => $ingredient->load('category'),
                'ingredients' => $this->getAllIngredientsWithStock(),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Failed to add ingredient: ' . $e->getMessage());
            
            return response()->json([
                'success' => false,
                'message' => 'Failed to add ingredient: ' . $e->getMessage(),
            ], 500);
        }
    }
    
    public function updateIngredient(Request $request, Ingredient $ingredient)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255|unique:ingredients,name,' . $ingredient->id,
            'unit' => 'required|string|max:50',
            'category_id' => 'nullable|exists:categories,id',
            'min_stock' => 'nullable|numeric|min:0',
            'cost_per_unit' => 'nullable|numeric|min:0',
            'pieces_per_box' => 'nullable|integer|min:0',
            'is_dry' => 'nullable|boolean',
            'total_price' => 'nullable|numeric|min:0',
        ]);
        
        try {
            DB::beginTransaction();
            
            $ingredient->update([
                'name' => $validated['name'],
                'unit' => $validated['unit'],
                'category_id' => $validated['category_id'] ?? null,
                'min_stock' => (float) ($validated['min_stock'] ?? 0),
                'pieces_per_box' => $validated['pieces_per_box'] ?? null,
                'is_dry' => $validated['is_dry'] ?? false,
            ]);
            
            // Update cost per unit for all stocks
            if (isset($validated['cost_per_unit'])) {
                foreach ($ingredient->stocks as $stock) {
                    $stock->cost_per_unit = (float) $validated['cost_per_unit'];
                    $stock->save();
                }
            }
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => 'Ingredient updated successfully!',
                'ingredients' => $this->getAllIngredientsWithStock(),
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
    
    public function deleteIngredient(Ingredient $ingredient)
    {
        try {
            if ($ingredient->items()->exists()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cannot delete ingredient that is used in recipes',
                ], 422);
            }
            
            $ingredient->stocks()->delete();
            $ingredient->transactions()->delete();
            $ingredient->delete();
            
            return response()->json([
                'success' => true,
                'message' => 'Ingredient deleted successfully',
                'ingredients' => $this->getAllIngredientsWithStock(),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to delete ingredient: ' . $e->getMessage(),
            ], 500);
        }
    }
    
    public function bulkUpdateStock(Request $request)
    {
        $validated = $request->validate([
            'receipt_number' => 'nullable|string|max:100',
            'supplier_name' => 'nullable|string|max:255',
            'receipt_date' => 'required|date',
            'notes' => 'nullable|string',
            'pool' => 'required|string|in:resto,kitchen',
            'items' => 'required|array|min:1',
            'items.*.ingredient_id' => 'required|exists:ingredients,id',
            'items.*.quantity' => 'required|numeric|min:0.001',
            'items.*.cost_per_unit' => 'required|numeric|min:0',
        ]);
        
        try {
            DB::beginTransaction();
            
            $pool = InventoryPool::where('code', $validated['pool'])->first();
            $receiptNumber = $validated['receipt_number'] ?? 'REC-' . date('Ymd') . '-' . rand(1000, 9999);
            
            $receipt = PurchaseReceipt::create([
                'receipt_number' => $receiptNumber,
                'supplier_name' => $validated['supplier_name'],
                'receipt_date' => $validated['receipt_date'],
                'notes' => $validated['notes'],
                'inventory_pool_id' => $pool->id,
                'user_id' => auth()->id(),
                'total_amount' => 0,
            ]);
            
            $totalAmount = 0;
            $updatedIngredients = [];
            
            foreach ($validated['items'] as $item) {
                $ingredient = Ingredient::find($item['ingredient_id']);
                $stock = IngredientStock::firstOrCreate(
                    [
                        'ingredient_id' => $item['ingredient_id'],
                        'inventory_pool_id' => $pool->id,
                    ],
                    [
                        'quantity' => 0,
                        'cost_per_unit' => (float) $item['cost_per_unit'],
                    ]
                );
                
                $oldQuantity = (float) $stock->quantity;
                $oldCost = (float) $stock->cost_per_unit;
                $newQuantity = $oldQuantity + (float) $item['quantity'];
                $itemTotal = (float) $item['quantity'] * (float) $item['cost_per_unit'];
                $totalAmount += $itemTotal;
                
                // Calculate weighted average cost
                $totalCost = ($oldQuantity * $oldCost) + ((float) $item['quantity'] * (float) $item['cost_per_unit']);
                $newCost = $newQuantity > 0 ? $totalCost / $newQuantity : (float) $item['cost_per_unit'];
                
                $stock->quantity = $newQuantity;
                $stock->cost_per_unit = round($newCost, 4);
                $stock->save();
                
                PurchaseReceiptItem::create([
                    'purchase_receipt_id' => $receipt->id,
                    'ingredient_id' => $item['ingredient_id'],
                    'quantity' => (float) $item['quantity'],
                    'cost_per_unit' => (float) $item['cost_per_unit'],
                    'total' => $itemTotal,
                ]);
                
                InventoryTransaction::create([
                    'ingredient_id' => $item['ingredient_id'],
                    'inventory_pool_id' => $pool->id,
                    'quantity_delta' => (float) $item['quantity'],
                    'reason' => 'purchase',
                    'user_id' => auth()->id(),
                    'notes' => "Receipt: {$receiptNumber} - Added {$item['quantity']} {$ingredient->unit} @ ₱{$item['cost_per_unit']}/unit",
                ]);
                
                $updatedIngredients[] = $ingredient->name;
            }
            
            $receipt->update(['total_amount' => $totalAmount]);
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => "Stock updated successfully for: " . implode(', ', $updatedIngredients),
                'receipt' => $receipt->load('items.ingredient'),
                'ingredients' => $this->getAllIngredientsWithStock(),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Bulk stock update failed: ' . $e->getMessage());
            
            return response()->json([
                'success' => false,
                'message' => 'Failed to update stock: ' . $e->getMessage(),
            ], 500);
        }
    }
    
    public function saveRecipe(Request $request, Item $item)
    {
        $validated = $request->validate([
            'ingredients' => 'required|array|min:1',
            'ingredients.*.id' => 'required|exists:ingredients,id',
            'ingredients.*.quantity_required' => 'required|numeric|min:0.001',
            'ingredients.*.unit' => 'nullable|string',
            'ingredients.*.notes' => 'nullable|string',
        ]);
        
        try {
            DB::beginTransaction();
            
            $syncData = [];
            foreach ($validated['ingredients'] as $ingredient) {
                $syncData[$ingredient['id']] = [
                    'quantity_required' => (float) $ingredient['quantity_required'],
                    'unit' => $ingredient['unit'] ?? null,
                    'notes' => $ingredient['notes'] ?? null,
                ];
            }
            
            $item->ingredients()->sync($syncData);
            $item->update(['has_recipe' => true]);
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => 'Recipe saved successfully!',
                'item' => $item->load('ingredients'),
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
    
    public function getItemRecipe(Item $item)
    {
        $item->load(['category', 'ingredients']);
        
        return response()->json([
            'success' => true,
            'item' => $item,
        ]);
    }
    
    public function checkAvailability(Request $request, Item $item)
    {
        $quantity = (float) $request->get('quantity', 1);
        $item->load('ingredients');
        
        $insufficient = [];
        $totalCost = 0;
        $maxPossible = null;
        
        foreach ($item->ingredients as $ingredient) {
            $required = (float) $ingredient->pivot->quantity_required * $quantity;
            
            $stock = $this->getIngredientStock($ingredient->id);
            $available = $stock;
            
            $costPerUnit = $this->getIngredientCost($ingredient->id);
            $totalCost += $required * $costPerUnit;
            
            $possibleForThis = floor($available / (float) $ingredient->pivot->quantity_required);
            if ($maxPossible === null || $possibleForThis < $maxPossible) {
                $maxPossible = $possibleForThis;
            }
            
            if ($available < $required) {
                $insufficient[] = [
                    'id' => $ingredient->id,
                    'name' => $ingredient->name,
                    'required' => round($required, 3),
                    'available' => round($available, 3),
                    'unit' => $ingredient->unit,
                    'shortage' => round($required - $available, 3),
                ];
            }
        }
        
        return response()->json([
            'success' => true,
            'available' => empty($insufficient),
            'insufficient_ingredients' => $insufficient,
            'total_cost' => round($totalCost, 2),
            'max_possible' => (int) $maxPossible ?? 0,
        ]);
    }
    
    public function getLowStockAlerts(Request $request)
    {
        $ingredients = $this->getAllIngredientsWithStock();
        
        $lowStock = collect($ingredients)->filter(function($ing) {
            return $ing['current_stock'] <= $ing['min_stock'] && $ing['current_stock'] > 0;
        })->values();
        
        $outOfStock = collect($ingredients)->filter(function($ing) {
            return $ing['current_stock'] <= 0;
        })->values();
        
        return response()->json([
            'success' => true,
            'low_stock' => $lowStock,
            'out_of_stock' => $outOfStock,
            'total_alerts' => $lowStock->count() + $outOfStock->count(),
        ]);
    }
    
    public function getTransactions(Request $request)
    {
        $transactions = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->when($request->ingredient_id, function($q, $id) {
                $q->where('ingredient_id', $id);
            })
            ->when($request->start_date, function($q, $date) {
                $q->whereDate('created_at', '>=', $date);
            })
            ->when($request->end_date, function($q, $date) {
                $q->whereDate('created_at', '<=', $date);
            })
            ->orderBy('created_at', 'desc')
            ->paginate(50);
        
        return response()->json([
            'success' => true,
            'transactions' => $transactions,
        ]);
    }
    
    public function getReceipt(PurchaseReceipt $receipt)
    {
        $receipt->load(['items.ingredient', 'user', 'pool']);
        
        return response()->json([
            'success' => true,
            'receipt' => $receipt,
        ]);
    }
    
    private function getAllIngredientsWithStock(): array
    {
        $restoPool = InventoryPool::where('code', 'resto')->first();
        $kitchenPool = InventoryPool::where('code', 'kitchen')->first();
        
        $ingredients = Ingredient::with('category')->orderBy('name')->get();
        $result = [];
        
        foreach ($ingredients as $ingredient) {
            // Get stock from both pools
            $restoStock = $restoPool ? $ingredient->stocks()->where('inventory_pool_id', $restoPool->id)->first() : null;
            $kitchenStock = $kitchenPool ? $ingredient->stocks()->where('inventory_pool_id', $kitchenPool->id)->first() : null;
            
            $stocks = [];
            
            if ($restoStock && $restoStock->quantity > 0) {
                $stocks[] = [
                    'pool' => 'resto',
                    'quantity' => (float) $restoStock->quantity,
                    'cost_per_unit' => (float) $restoStock->cost_per_unit,
                ];
            }
            
            if ($kitchenStock && $kitchenStock->quantity > 0) {
                $stocks[] = [
                    'pool' => 'kitchen',
                    'quantity' => (float) $kitchenStock->quantity,
                    'cost_per_unit' => (float) $kitchenStock->cost_per_unit,
                ];
            }
            
            // Default to resto if no stock exists
            if (empty($stocks)) {
                $stocks[] = [
                    'pool' => $restoStock ? 'resto' : 'kitchen',
                    'quantity' => (float) ($restoStock->quantity ?? $kitchenStock->quantity ?? 0),
                    'cost_per_unit' => (float) ($restoStock->cost_per_unit ?? $kitchenStock->cost_per_unit ?? 0),
                ];
            }
            
            // Use the first stock for main display
            $mainStock = $stocks[0];
            $currentStock = $mainStock['quantity'];
            $costPerUnit = $mainStock['cost_per_unit'];
            $totalValue = $currentStock * $costPerUnit;
            
            // Combine stocks for total value
            $totalStockValue = 0;
            foreach ($stocks as $s) {
                $totalStockValue += $s['quantity'] * $s['cost_per_unit'];
            }
            
            $result[] = [
                'id' => $ingredient->id,
                'name' => $ingredient->name,
                'unit' => $ingredient->unit,
                'category' => $ingredient->category ? [
                    'id' => $ingredient->category->id,
                    'name' => $ingredient->category->name,
                ] : null,
                'category_id' => $ingredient->category_id,
                'pool' => $mainStock['pool'],
                'current_stock' => $currentStock,
                'quantity' => $currentStock,
                'min_stock' => (float) ($ingredient->min_stock ?? 0),
                'cost_per_unit' => $costPerUnit,
                'total_value' => $totalStockValue,
                'pieces_per_box' => $ingredient->pieces_per_box,
                'is_dry' => (bool) $ingredient->is_dry,
                'status' => $this->getStockStatus($currentStock, (float) ($ingredient->min_stock ?? 0)),
                'stocks' => $stocks,
            ];
        }
        
        return $result;
    }
    
    private function getStockStatus(float $current, float $min): string
    {
        if ($current <= 0) return 'out_of_stock';
        if ($current <= $min) return 'low';
        return 'good';
    }
    
    private function getIngredientStock(int $ingredientId): float
    {
        $restoPool = InventoryPool::where('code', 'resto')->first();
        $kitchenPool = InventoryPool::where('code', 'kitchen')->first();
        
        $total = 0.0;
        
        if ($restoPool) {
            $restoStock = IngredientStock::where('ingredient_id', $ingredientId)
                ->where('inventory_pool_id', $restoPool->id)
                ->first();
            $total += (float) ($restoStock->quantity ?? 0);
        }
        
        if ($kitchenPool) {
            $kitchenStock = IngredientStock::where('ingredient_id', $ingredientId)
                ->where('inventory_pool_id', $kitchenPool->id)
                ->first();
            $total += (float) ($kitchenStock->quantity ?? 0);
        }
        
        return $total;
    }
    
    private function getIngredientCost(int $ingredientId): float
    {
        $restoPool = InventoryPool::where('code', 'resto')->first();
        
        if ($restoPool) {
            $stock = IngredientStock::where('ingredient_id', $ingredientId)
                ->where('inventory_pool_id', $restoPool->id)
                ->first();
            
            if ($stock && $stock->cost_per_unit > 0) {
                return (float) $stock->cost_per_unit;
            }
        }
        
        return 0;
    }

    // ==================== STOCK VALUE ====================

    public function getStockValue(Request $request)
    {
        $ingredients = $this->getAllIngredientsWithStock();
        $total = collect($ingredients)->sum('total_value');

        $byCategory = collect($ingredients)
            ->groupBy(fn($i) => $i['category']['name'] ?? 'Uncategorized')
            ->map(fn($g, $cat) => [
                'category' => $cat,
                'count'    => $g->count(),
                'value'    => round($g->sum('total_value'), 2),
            ])->values();

        $byPool = collect($ingredients)
            ->groupBy(fn($i) => $i['pool'] ?: 'unassigned')
            ->map(fn($g, $pool) => [
                'pool'  => $pool,
                'count' => $g->count(),
                'value' => round($g->sum('total_value'), 2),
            ])->values();

        return response()->json([
            'success'    => true,
            'stockValue' => [
                'total_value'        => round($total, 2),
                'by_category'        => $byCategory,
                'by_pool'            => $byPool,
                'ingredient_values'  => collect($ingredients)->map(fn($i) => [
                    'id'            => $i['id'],
                    'name'          => $i['name'],
                    'unit'          => $i['unit'],
                    'category'      => $i['category']['name'] ?? null,
                    'pool'          => $i['pool'],
                    'current_stock' => round($i['current_stock'], 3),
                    'cost_per_unit' => round($i['cost_per_unit'], 4),
                    'total_value'   => round($i['total_value'], 2),
                    'status'        => $i['status'],
                ])->values(),
            ],
        ]);
    }

    // ==================== STOCK RETURN ====================

    public function storeStockReturn(Request $request)
    {
        $validated = $request->validate([
            'ingredient_id' => 'required|exists:ingredients,id',
            'pool'          => 'required|string|in:resto,kitchen',
            'quantity'      => 'required|numeric|min:0.001',
            'reason'        => 'nullable|string|max:500',
            'notes'         => 'nullable|string|max:1000',
        ]);

        try {
            DB::beginTransaction();
            $pool  = InventoryPool::where('code', $validated['pool'])->firstOrFail();
            $stock = IngredientStock::where('ingredient_id', $validated['ingredient_id'])
                ->where('inventory_pool_id', $pool->id)->firstOrFail();

            $quantity = (float) $validated['quantity'];
            if ($stock->quantity < $quantity) {
                return response()->json(['success' => false, 'message' => 'Return quantity exceeds available stock.'], 422);
            }

            $stock->quantity -= $quantity;
            $stock->save();

            InventoryTransaction::create([
                'ingredient_id'     => $validated['ingredient_id'],
                'inventory_pool_id' => $pool->id,
                'quantity_delta'    => -$quantity,
                'reason'            => 'stock_return',
                'user_id'           => auth()->id(),
                'notes'             => $validated['notes'] ?? $validated['reason'] ?? 'Stock return',
            ]);

            DB::commit();
            return response()->json(['success' => true, 'message' => 'Stock return recorded.', 'ingredients' => $this->getAllIngredientsWithStock()]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getStockReturns(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->where('reason', 'stock_return')
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 50))
            ->get()
            ->map(fn($t) => [
                'id'         => $t->id,
                'ingredient' => $t->ingredient?->name ?? '—',
                'unit'       => $t->ingredient?->unit ?? '',
                'pool'       => $t->pool?->name ?? '—',
                'quantity'   => abs($t->quantity_delta),
                'notes'      => $t->notes,
                'user'       => $t->user?->name ?? 'System',
                'created_at' => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }

    // ==================== STOCK TAKE ====================

    public function submitStockTake(Request $request)
    {
        $validated = $request->validate([
            'batch_label' => 'nullable|string|max:255',
            'notes'       => 'nullable|string',
            'items'       => 'required|array|min:1',
            'items.*.ingredient_id'    => 'required|exists:ingredients,id',
            'items.*.pool'             => 'required|string|in:resto,kitchen',
            'items.*.counted_quantity' => 'required|numeric|min:0',
        ]);

        try {
            DB::beginTransaction();
            $batchLabel  = $validated['batch_label'] ?? 'Stock Take ' . now()->format('Y-m-d H:i');
            $adjustments = [];

            foreach ($validated['items'] as $item) {
                $pool  = InventoryPool::where('code', $item['pool'])->first();
                if (!$pool) continue;

                $stock     = IngredientStock::where('ingredient_id', $item['ingredient_id'])
                    ->where('inventory_pool_id', $pool->id)->first();
                $systemQty  = $stock ? (float) $stock->quantity : 0;
                $countedQty = (float) $item['counted_quantity'];
                $delta      = $countedQty - $systemQty;

                if ($stock) {
                    $stock->quantity = $countedQty;
                    $stock->save();
                } else {
                    IngredientStock::create([
                        'ingredient_id'     => $item['ingredient_id'],
                        'inventory_pool_id' => $pool->id,
                        'quantity'          => $countedQty,
                        'cost_per_unit'     => 0,
                    ]);
                }

                InventoryTransaction::create([
                    'ingredient_id'     => $item['ingredient_id'],
                    'inventory_pool_id' => $pool->id,
                    'quantity_delta'    => $delta,
                    'reason'            => 'stock_take',
                    'user_id'           => auth()->id(),
                    'notes'             => "{$batchLabel}: System=" . round($systemQty, 3) . ", Counted=" . round($countedQty, 3) . ", Variance=" . round($delta, 3) . ". " . ($validated['notes'] ?? ''),
                ]);

                $adjustments[] = ['ingredient_id' => $item['ingredient_id'], 'system_qty' => $systemQty, 'counted_qty' => $countedQty, 'variance' => $delta];
            }

            DB::commit();
            return response()->json(['success' => true, 'message' => "Stock take completed: {$batchLabel}", 'adjustments' => $adjustments, 'ingredients' => $this->getAllIngredientsWithStock()]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getStockTakes(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->where('reason', 'stock_take')
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 50))
            ->get()
            ->map(fn($t) => [
                'id'             => $t->id,
                'ingredient'     => $t->ingredient?->name ?? '—',
                'unit'           => $t->ingredient?->unit ?? '',
                'pool'           => $t->pool?->name ?? '—',
                'quantity_delta' => round($t->quantity_delta, 3),
                'notes'          => $t->notes,
                'user'           => $t->user?->name ?? 'System',
                'created_at'     => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }

    // ==================== STOCK LOSS ====================

    public function storeStockLoss(Request $request)
    {
        $validated = $request->validate([
            'ingredient_id' => 'required|exists:ingredients,id',
            'pool'          => 'required|string|in:resto,kitchen',
            'quantity'      => 'required|numeric|min:0.001',
            'loss_type'     => 'required|string|in:spoilage,breakage,theft,other',
            'notes'         => 'nullable|string|max:1000',
        ]);

        try {
            DB::beginTransaction();
            $pool  = InventoryPool::where('code', $validated['pool'])->firstOrFail();
            $stock = IngredientStock::where('ingredient_id', $validated['ingredient_id'])
                ->where('inventory_pool_id', $pool->id)->firstOrFail();

            $quantity = (float) $validated['quantity'];
            $deduct = min($quantity, (float) $stock->quantity);
            $stock->quantity -= $deduct;
            $stock->save();

            InventoryTransaction::create([
                'ingredient_id'     => $validated['ingredient_id'],
                'inventory_pool_id' => $pool->id,
                'quantity_delta'    => -$deduct,
                'reason'            => 'stock_loss',
                'user_id'           => auth()->id(),
                'notes'             => "[{$validated['loss_type']}] " . ($validated['notes'] ?? 'Stock loss recorded'),
            ]);

            DB::commit();
            return response()->json(['success' => true, 'message' => 'Stock loss recorded.', 'ingredients' => $this->getAllIngredientsWithStock()]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getStockLosses(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->where('reason', 'stock_loss')
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 50))
            ->get()
            ->map(fn($t) => [
                'id'         => $t->id,
                'ingredient' => $t->ingredient?->name ?? '—',
                'unit'       => $t->ingredient?->unit ?? '',
                'pool'       => $t->pool?->name ?? '—',
                'quantity'   => abs($t->quantity_delta),
                'notes'      => $t->notes,
                'user'       => $t->user?->name ?? 'System',
                'created_at' => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }

    // ==================== STOCK TRANSFER ====================

    public function transferStock(Request $request)
    {
        $validated = $request->validate([
            'ingredient_id' => 'required|exists:ingredients,id',
            'from_pool'     => 'required|string|in:resto,kitchen',
            'to_pool'       => 'required|string|in:resto,kitchen',
            'quantity'      => 'required|numeric|min:0.001',
            'notes'         => 'nullable|string|max:1000',
        ]);

        if ($validated['from_pool'] === $validated['to_pool']) {
            return response()->json(['success' => false, 'message' => 'Source and destination pools must differ.'], 422);
        }

        try {
            DB::beginTransaction();
            $fromPool  = InventoryPool::where('code', $validated['from_pool'])->firstOrFail();
            $toPool    = InventoryPool::where('code', $validated['to_pool'])->firstOrFail();
            $fromStock = IngredientStock::where('ingredient_id', $validated['ingredient_id'])
                ->where('inventory_pool_id', $fromPool->id)->firstOrFail();

            $quantity = (float) $validated['quantity'];
            if ($fromStock->quantity < $quantity) {
                return response()->json(['success' => false, 'message' => 'Transfer quantity exceeds available stock.'], 422);
            }

            $fromStock->quantity -= $quantity;
            $fromStock->save();

            $toStock = IngredientStock::firstOrCreate(
                ['ingredient_id' => $validated['ingredient_id'], 'inventory_pool_id' => $toPool->id],
                ['quantity' => 0, 'cost_per_unit' => $fromStock->cost_per_unit]
            );
            $toStock->quantity += $quantity;
            $toStock->save();

            $ingredient = Ingredient::find($validated['ingredient_id']);
            $note = "Transfer " . round($quantity, 3) . " {$ingredient->unit} from {$validated['from_pool']} → {$validated['to_pool']}. " . ($validated['notes'] ?? '');

            InventoryTransaction::create(['ingredient_id' => $validated['ingredient_id'], 'inventory_pool_id' => $fromPool->id, 'quantity_delta' => -$quantity, 'reason' => 'stock_transfer_out', 'user_id' => auth()->id(), 'notes' => $note]);
            InventoryTransaction::create(['ingredient_id' => $validated['ingredient_id'], 'inventory_pool_id' => $toPool->id,   'quantity_delta' =>  $quantity, 'reason' => 'stock_transfer_in',  'user_id' => auth()->id(), 'notes' => $note]);

            DB::commit();
            return response()->json(['success' => true, 'message' => "Transferred " . round($quantity, 3) . " {$ingredient->unit} of {$ingredient->name}.", 'ingredients' => $this->getAllIngredientsWithStock()]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getStockTransfers(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->whereIn('reason', ['stock_transfer_out', 'stock_transfer_in'])
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 50))
            ->get()
            ->map(fn($t) => [
                'id'         => $t->id,
                'ingredient' => $t->ingredient?->name ?? '—',
                'unit'       => $t->ingredient?->unit ?? '',
                'pool'       => $t->pool?->name ?? '—',
                'direction'  => $t->reason === 'stock_transfer_out' ? 'out' : 'in',
                'quantity'   => abs($t->quantity_delta),
                'notes'      => $t->notes,
                'user'       => $t->user?->name ?? 'System',
                'created_at' => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }

    // ==================== AUDIT TRAIL ====================

    public function getAuditTrailData(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->when($request->ingredient_id, fn($q, $id) => $q->where('ingredient_id', $id))
            ->when($request->reason, fn($q, $r) => $q->where('reason', $r))
            ->when($request->start_date, fn($q, $d) => $q->whereDate('created_at', '>=', $d))
            ->when($request->end_date,   fn($q, $d) => $q->whereDate('created_at', '<=', $d))
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 100))
            ->get()
            ->map(fn($t) => [
                'id'             => $t->id,
                'ingredient'     => $t->ingredient?->name ?? '—',
                'unit'           => $t->ingredient?->unit ?? '',
                'pool'           => $t->pool?->name ?? '—',
                'quantity_delta' => round($t->quantity_delta, 3),
                'reason'         => $t->reason,
                'notes'          => $t->notes,
                'user'           => $t->user?->name ?? 'System',
                'created_at'     => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }

    // ==================== WASTAGE ====================

    public function storeWastage(Request $request)
    {
        $validated = $request->validate([
            'ingredient_id'  => 'required|exists:ingredients,id',
            'pool'           => 'required|string|in:resto,kitchen',
            'quantity'       => 'required|numeric|min:0.001',
            'wastage_reason' => 'nullable|string|max:500',
            'notes'          => 'nullable|string|max:1000',
        ]);

        try {
            DB::beginTransaction();
            $pool  = InventoryPool::where('code', $validated['pool'])->firstOrFail();
            $stock = IngredientStock::where('ingredient_id', $validated['ingredient_id'])
                ->where('inventory_pool_id', $pool->id)->firstOrFail();

            $quantity = (float) $validated['quantity'];
            $deduct = min($quantity, (float) $stock->quantity);
            $stock->quantity = max(0, $stock->quantity - $deduct);
            $stock->save();

            InventoryTransaction::create([
                'ingredient_id'     => $validated['ingredient_id'],
                'inventory_pool_id' => $pool->id,
                'quantity_delta'    => -$deduct,
                'reason'            => 'wastage',
                'user_id'           => auth()->id(),
                'notes'             => ($validated['wastage_reason'] ? "[{$validated['wastage_reason']}] " : '') . ($validated['notes'] ?? 'Wastage recorded'),
            ]);

            DB::commit();
            return response()->json(['success' => true, 'message' => 'Wastage recorded.', 'ingredients' => $this->getAllIngredientsWithStock()]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    public function getWastageData(Request $request)
    {
        $records = InventoryTransaction::with(['ingredient', 'user', 'pool'])
            ->where('reason', 'wastage')
            ->orderBy('created_at', 'desc')
            ->limit((int) $request->get('limit', 50))
            ->get()
            ->map(fn($t) => [
                'id'         => $t->id,
                'ingredient' => $t->ingredient?->name ?? '—',
                'unit'       => $t->ingredient?->unit ?? '',
                'pool'       => $t->pool?->name ?? '—',
                'quantity'   => abs($t->quantity_delta),
                'notes'      => $t->notes,
                'user'       => $t->user?->name ?? 'System',
                'created_at' => $t->created_at->toISOString(),
            ]);

        return response()->json(['success' => true, 'records' => $records]);
    }
}
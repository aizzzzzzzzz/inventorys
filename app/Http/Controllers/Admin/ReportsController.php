<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\Item;
use App\Models\KitchenItem;
use App\Models\Ingredient;
use App\Models\IngredientStock;
use App\Models\InventoryItem;
use App\Models\Category;
use App\Models\InventoryPool;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Carbon\Carbon;

class ReportsController extends Controller
{
    /**
     * Display comprehensive reports dashboard with COGS and profit analytics
     */
    public function index(Request $request)
    {
        // Date range (default to current month)
        $startDate = $request->get('start_date', date('Y-m-d'));
        $endDate = $request->get('end_date', date('Y-m-d'));

        // Add time component to include the full end date
        $startDateTime = $startDate . ' 00:00:00';
        $endDateTime = $endDate . ' 23:59:59';

        // ========== KEY METRICS ==========
        $metrics = $this->calculateKeyMetrics($startDateTime, $endDateTime);

        // ========== REVENUE VS COGS CHART DATA ==========
        $revenueVsCogsData = $this->getRevenueVsCogsData($startDateTime, $endDateTime);

        // ========== PROFIT MARGIN TREND ==========
        $profitMarginTrend = $this->getProfitMarginTrend($startDateTime, $endDateTime);

        // ========== TOP PERFORMING ITEMS (BY PROFIT) ==========
        $topItems = $this->getTopPerformingItems($startDateTime, $endDateTime, 10);

        // ========== INVENTORY VALUATION ==========
        $inventoryValuation = $this->calculateInventoryValuation();

        // ========== RECENT TRANSACTIONS ==========
        $recentTransactions = $this->getRecentTransactions($startDateTime, $endDateTime);

        // ========== SALES RECORDS ==========
        $salesRecords = $this->getSalesRecords($startDateTime, $endDateTime);

        // ========== PAYMENT METHODS BREAKDOWN ==========
        $paymentMethods = $this->getPaymentMethodsBreakdown($startDateTime, $endDateTime);

        // ========== ORDER TYPES BREAKDOWN ==========
        $orderTypes = $this->getOrderTypesBreakdown($startDateTime, $endDateTime);

        // ========== STOCK ALERTS ==========
        $stockAlerts = $this->getStockAlerts();

        // ========== EXPENSES DATA ==========
        $expensesData = $this->getExpensesData($startDateTime, $endDateTime);

        // ========== TOP SELLING ITEMS ==========
        $topSellingItems = $this->getTopSellingItems($startDateTime, $endDateTime);

        return Inertia::render('Admin/Reports', [
            'metrics' => $metrics,
            'revenueVsCogsData' => $revenueVsCogsData,
            'profitMarginTrend' => $profitMarginTrend,
            'topItems' => $topItems,
            'inventoryValuation' => $inventoryValuation,
            'recentTransactions' => $recentTransactions,
            'salesRecords' => $salesRecords,
            'paymentMethods' => $paymentMethods,
            'orderTypes' => $orderTypes,
            'stockAlerts' => $stockAlerts,
            'expensesData' => $expensesData,
            'topSellingItems' => $topSellingItems,
            'filters' => [
                'start_date' => $startDate,
                'end_date' => $endDate,
            ],
        ]);
    }

    /**
     * Calculate key financial metrics
     */
    private function calculateKeyMetrics($startDate, $endDate)
    {
        $completedOrders = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->get();

        $totalRevenue = $completedOrders->sum('total_amount') ?? 0;
        $totalCOGS = $completedOrders->sum(function($order) {
            return (float) ($order->total_cost ?? 0);
        });
        $grossProfit = $totalRevenue - $totalCOGS;
        $profitMargin = $totalRevenue > 0 ? ($grossProfit / $totalRevenue) * 100 : 0;

        $totalOrders = $completedOrders->count();
        $averageOrderValue = $totalOrders > 0 ? $totalRevenue / $totalOrders : 0;
        $averageCOGS = $totalOrders > 0 ? $totalCOGS / $totalOrders : 0;
        $averageProfit = $totalOrders > 0 ? $grossProfit / $totalOrders : 0;

        // Calculate cost percentage
        $costPercentage = $totalRevenue > 0 ? ($totalCOGS / $totalRevenue) * 100 : 0;

        return [
            'total_revenue' => round($totalRevenue, 2),
            'total_cogs' => round($totalCOGS, 2),
            'gross_profit' => round($grossProfit, 2),
            'profit_margin' => round($profitMargin, 2),
            'cost_percentage' => round($costPercentage, 2),
            'total_orders' => $totalOrders,
            'average_order_value' => round($averageOrderValue, 2),
            'average_cogs' => round($averageCOGS, 2),
            'average_profit' => round($averageProfit, 2),
        ];
    }

    /**
     * Get revenue vs COGS data for bar chart (grouped by date)
     */
    private function getRevenueVsCogsData($startDate, $endDate)
    {
        return Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('SUM(total_amount) as revenue'),
                DB::raw('SUM(COALESCE(total_cost, 0)) as cogs'),
                DB::raw('SUM(total_amount - COALESCE(total_cost, 0)) as profit')
            )
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date', 'ASC')
            ->get()
            ->map(function($item) {
                return [
                    'date' => $item->date,
                    'revenue' => (float) $item->revenue,
                    'cogs' => (float) $item->cogs,
                    'profit' => (float) $item->profit,
                ];
            });
    }

    /**
     * Get profit margin trend for line chart
     */
    private function getProfitMarginTrend($startDate, $endDate)
    {
        return Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('SUM(total_amount) as revenue'),
                DB::raw('SUM(COALESCE(total_cost, 0)) as cogs')
            )
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date', 'ASC')
            ->get()
            ->map(function($item) {
                $profit = $item->revenue - $item->cogs;
                $margin = $item->revenue > 0 ? ($profit / $item->revenue) * 100 : 0;

                return [
                    'date' => $item->date,
                    'margin' => round($margin, 2),
                ];
            });
    }

    /**
     * Get top performing items by profit
     */
    private function getTopPerformingItems($startDate, $endDate, $limit = 10)
    {
        // Check if recipes table exists
        if (!\Schema::hasTable('recipes')) {
            // Fallback: return empty array if recipes table doesn't exist
            return collect([]);
        }

        // Get all completed orders in date range
        $orderIds = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->pluck('id');

        if ($orderIds->isEmpty()) {
            return collect([]);
        }

        // Get sale items with their recipes
        $items = DB::table('sale_items')
            ->whereIn('sale_id', $orderIds)
            ->join('items', 'sale_items.item_id', '=', 'items.id')
            ->leftJoin('recipes', 'items.id', '=', 'recipes.item_id')
            ->leftJoin('inventory_items', 'recipes.inventory_item_id', '=', 'inventory_items.id')
            ->select(
                'items.id as item_id',
                'items.name as item_name',
                'sale_items.quantity as sold_quantity',
                'sale_items.unit_price as unit_price',
                'inventory_items.cost_per_unit',
                'recipes.qty as recipe_qty',
                DB::raw('sale_items.quantity * sale_items.unit_price as item_revenue'),
                DB::raw('COALESCE(recipes.qty, 0) * COALESCE(inventory_items.cost_per_unit, 0) * sale_items.quantity as item_cost')
            )
            ->get();

        // Aggregate by item
        $aggregated = $items->groupBy('item_id')->map(function($group) {
            $totalRevenue = $group->sum('item_revenue');
            $totalCost = $group->sum('item_cost');
            $totalProfit = $totalRevenue - $totalCost;
            $profitMargin = $totalRevenue > 0 ? ($totalProfit / $totalRevenue) * 100 : 0;

            return [
                'item_id' => $group->first()->item_id,
                'item_name' => $group->first()->item_name,
                'units_sold' => $group->sum('sold_quantity'),
                'total_revenue' => round($totalRevenue, 2),
                'total_cost' => round($totalCost, 2),
                'gross_profit' => round($totalProfit, 2),
                'profit_margin' => round($profitMargin, 2),
            ];
        })->sortByDesc('gross_profit')
         ->take($limit)
         ->values();

        return $aggregated;
    }

    /**
     * Calculate inventory valuation report
     * Total value = SUM(quantity × cost_per_unit) for all items in stock
     */
    private function calculateInventoryValuation($categoryId = null, $poolId = null)
    {
        // Check if ingredient_stocks table exists
        if (!Schema::hasTable('ingredient_stocks')) {
            return [
                'items' => [],
                'summary' => [
                    'total_valuation' => 0,
                    'total_items' => 0,
                    'total_skus' => 0,
                ],
            ];
        }

        // Get ingredient stocks with quantity > 0, joined with ingredients and categories
        $query = DB::table('ingredient_stocks')
            ->join('ingredients', 'ingredient_stocks.ingredient_id', '=', 'ingredients.id')
            ->leftJoin('categories', 'ingredients.category_id', '=', 'categories.id')
            ->leftJoin('inventory_pools', 'ingredient_stocks.inventory_pool_id', '=', 'inventory_pools.id')
            ->select(
                'ingredient_stocks.id',
                'ingredients.name',
                'ingredient_stocks.quantity',
                'ingredients.unit',
                'ingredient_stocks.cost_per_unit',
                'categories.name as category_name',
                'inventory_pools.name as pool_name',
                DB::raw('ingredient_stocks.quantity * ingredient_stocks.cost_per_unit as total_value')
            )
            ->where('ingredient_stocks.quantity', '>', 0);

        // Apply category filter if provided
        if ($categoryId) {
            $query->where('ingredients.category_id', $categoryId);
        }

        // Apply pool filter if provided
        if ($poolId) {
            $query->where('ingredient_stocks.inventory_pool_id', $poolId);
        }

        $items = $query->orderByRaw('ingredient_stocks.quantity * ingredient_stocks.cost_per_unit DESC')
            ->get();

        $totalValuation = $items->sum('total_value');
        $totalItems = $items->sum('quantity');

        return [
            'items' => $items,
            'summary' => [
                'total_valuation' => round($totalValuation, 2),
                'total_items' => $totalItems,
                'total_skus' => $items->count(),
            ],
        ];
    }

    /**
     * Display inventory valuation report page
     */
    public function inventoryValuation(Request $request)
    {
        $categoryId = $request->get('category_id');
        $poolId = $request->get('pool_id');

        $inventoryValuation = $this->calculateInventoryValuation($categoryId, $poolId);

        // Get categories for filter dropdown
        $categories = Category::orderBy('name')->get(['id', 'name']);

        // Get inventory pools for filter dropdown
        $pools = InventoryPool::orderBy('name')->get(['id', 'name', 'code']);

        // Get valuation by category for chart
        $valuationByCategory = DB::table('ingredient_stocks')
            ->join('ingredients', 'ingredient_stocks.ingredient_id', '=', 'ingredients.id')
            ->leftJoin('categories', 'ingredients.category_id', '=', 'categories.id')
            ->select(
                DB::raw('COALESCE(categories.name, \'Uncategorized\') as category'),
                DB::raw('SUM(ingredient_stocks.quantity * ingredient_stocks.cost_per_unit) as total_value'),
                DB::raw('COUNT(DISTINCT ingredients.id) as item_count')
            )
            ->where('ingredient_stocks.quantity', '>', 0)
            ->groupBy('categories.name')
            ->orderBy('total_value', 'DESC')
            ->get();

        // Get valuation by pool for chart
        $valuationByPool = DB::table('ingredient_stocks')
            ->join('inventory_pools', 'ingredient_stocks.inventory_pool_id', '=', 'inventory_pools.id')
            ->select(
                'inventory_pools.name as pool',
                'inventory_pools.code as pool_code',
                DB::raw('SUM(ingredient_stocks.quantity * ingredient_stocks.cost_per_unit) as total_value'),
                DB::raw('SUM(ingredient_stocks.quantity) as total_units')
            )
            ->where('ingredient_stocks.quantity', '>', 0)
            ->groupBy('inventory_pools.id', 'inventory_pools.name', 'inventory_pools.code')
            ->get();

        // Get top 10 items by value
        $topItems = DB::table('ingredient_stocks')
            ->join('ingredients', 'ingredient_stocks.ingredient_id', '=', 'ingredients.id')
            ->select(
                'ingredients.name',
                DB::raw('ingredient_stocks.quantity * ingredient_stocks.cost_per_unit as total_value'),
                'ingredient_stocks.quantity',
                'ingredients.unit'
            )
            ->where('ingredient_stocks.quantity', '>', 0)
            ->orderByRaw('ingredient_stocks.quantity * ingredient_stocks.cost_per_unit DESC')
            ->limit(10)
            ->get();

        return Inertia::render('Admin/Reports/InventoryValuation', [
            'items' => $inventoryValuation['items'],
            'summary' => $inventoryValuation['summary'],
            'filters' => [
                'category_id' => $categoryId,
                'pool_id' => $poolId,
            ],
            'categories' => $categories,
            'pools' => $pools,
            'charts' => [
                'by_category' => $valuationByCategory,
                'by_pool' => $valuationByPool,
                'top_items' => $topItems,
            ],
        ]);
    }

    /**
     * Get low margin items (items with lowest profit margin)
     */
    private function getLowMarginItems($startDate, $endDate, $limit = 5)
    {
        $orderIds = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->pluck('id');

        if ($orderIds->isEmpty()) {
            return collect([]);
        }

        // Get items with their COGS from sale_items
        $items = SaleItem::whereIn('sale_id', $orderIds)
            ->whereNotNull('item_id')
            ->with('item')
            ->get()
            ->groupBy('item_id')
            ->map(function ($group) {
                $totalRevenue = $group->sum('total_price');
                $totalCogs = $group->sum(function ($item) {
                    return ($item->cogs ?? 0) * $item->quantity;
                });
                $totalProfit = $totalRevenue - $totalCogs;
                $profitMargin = $totalRevenue > 0 ? ($totalProfit / $totalRevenue) * 100 : 0;

                return [
                    'item_id' => $group->first()->item_id,
                    'item_name' => $group->first()->item?->name ?? 'Unknown',
                    'units_sold' => $group->sum('quantity'),
                    'total_revenue' => round($totalRevenue, 2),
                    'total_cost' => round($totalCogs, 2),
                    'gross_profit' => round($totalProfit, 2),
                    'profit_margin' => round($profitMargin, 2),
                ];
            })
            ->sortBy('profit_margin')
            ->take($limit)
            ->values();

        return $items;
    }

    /**
     * Get category performance report
     */
    private function getCategoryPerformance($startDate, $endDate)
    {
        $orderIds = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->pluck('id');

        if ($orderIds->isEmpty()) {
            return collect([]);
        }

        // Get performance by category
        $categories = DB::table('sale_items')
            ->whereIn('sale_id', $orderIds)
            ->join('items', 'sale_items.item_id', '=', 'items.id')
            ->join('categories', 'items.category_id', '=', 'categories.id')
            ->select(
                'categories.id as category_id',
                'categories.name as category_name',
                DB::raw('SUM(sale_items.total_price) as total_revenue'),
                DB::raw('SUM(COALESCE(sale_items.cogs, 0) * sale_items.quantity) as total_cogs'),
                DB::raw('SUM(sale_items.quantity) as units_sold')
            )
            ->groupBy('categories.id', 'categories.name')
            ->orderBy('total_revenue', 'DESC')
            ->get()
            ->map(function ($item) {
                $profit = $item->total_revenue - $item->total_cogs;
                $margin = $item->total_revenue > 0 ? ($profit / $item->total_revenue) * 100 : 0;

                return [
                    'category_id' => $item->category_id,
                    'category_name' => $item->category_name,
                    'units_sold' => (int) $item->units_sold,
                    'total_revenue' => round($item->total_revenue, 2),
                    'total_cogs' => round($item->total_cogs, 2),
                    'gross_profit' => round($profit, 2),
                    'profit_margin' => round($margin, 2),
                ];
            });

        return $categories;
    }

    /**
     * Get daily summary statistics
     */
    private function getDailyStats($startDate, $endDate)
    {
        return Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->select(
                DB::raw('DATE(created_at) as date'),
                DB::raw('COUNT(*) as orders_count'),
                DB::raw('SUM(total_amount) as revenue'),
                DB::raw('SUM(COALESCE(total_cost, 0)) as cogs'),
                DB::raw('SUM(total_amount - COALESCE(total_cost, 0)) as profit'),
                DB::raw('AVG(total_amount) as avg_order_value'),
                DB::raw('AVG(COALESCE(total_cost, 0)) as avg_cogs')
            )
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date', 'ASC')
            ->get()
            ->map(function ($item) {
                $margin = $item->revenue > 0 ? (($item->revenue - $item->cogs) / $item->revenue) * 100 : 0;

                return [
                    'date' => $item->date,
                    'orders_count' => (int) $item->orders_count,
                    'revenue' => round($item->revenue, 2),
                    'cogs' => round($item->cogs, 2),
                    'profit' => round($item->profit, 2),
                    'avg_order_value' => round($item->avg_order_value, 2),
                    'avg_cogs' => round($item->avg_cogs, 2),
                    'profit_margin' => round($margin, 2),
                ];
            });
    }

    /**
     * Export COGS report to CSV
     */
    public function exportCogs(Request $request)
    {
        $startDate = $request->get('start_date', date('Y-m-01'));
        $endDate = $request->get('end_date', date('Y-m-d'));

        $orders = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->with(['saleItems.item', 'customer'])
            ->orderBy('created_at', 'DESC')
            ->get();

        $csvData = "Date,Order #,Invoice #,Customer,Revenue,COGS,Gross Profit,Profit Margin%\n";

        foreach ($orders as $order) {
            $profit = $order->total_amount - ($order->total_cost ?? 0);
            $margin = $order->total_amount > 0 ? ($profit / $order->total_amount) * 100 : 0;

            $csvData .= sprintf(
                "%s,%s,%s,%s,%.2f,%.2f,%.2f,%.2f\n",
                $order->created_at->format('Y-m-d'),
                $order->order_number,
                $order->invoice_number ?? 'N/A',
                $order->customer_name ?? 'Walk-in',
                $order->total_amount,
                $order->total_cost ?? 0,
                $profit,
                $margin
            );
        }

        return response($csvData, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="cogs_report_' . $startDate . '_to_' . $endDate . '.csv"',
        ]);
    }

    /**
     * Export item-level COGS report to CSV
     */
    public function exportItemCogs(Request $request)
    {
        $startDate = $request->get('start_date', date('Y-m-01'));
        $endDate = $request->get('end_date', date('Y-m-d'));

        $orderIds = Sale::where('status', 'completed')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->pluck('id');

        $items = SaleItem::whereIn('sale_id', $orderIds)
            ->with(['item', 'kitchenItem'])
            ->orderBy('created_at')
            ->get();

        $csvData = "Date,Order #,Item Name,Quantity,Unit Price,Unit COGS,Total Revenue,Total COGS,Gross Profit,Profit Margin%\n";

        foreach ($items as $item) {
            $itemName = $item->item?->name ?? $item->kitchenItem?->name ?? 'Unknown';
            $unitCogs = $item->cogs ?? 0;
            $totalRevenue = $item->total_price;
            $totalCogs = $unitCogs * $item->quantity;
            $profit = $totalRevenue - $totalCogs;
            $margin = $totalRevenue > 0 ? ($profit / $totalRevenue) * 100 : 0;

            $csvData .= sprintf(
                "%s,%s,%s,%d,%.2f,%.2f,%.2f,%.2f,%.2f,%.2f\n",
                $item->sale->created_at->format('Y-m-d'),
                $item->sale->order_number,
                $itemName,
                (int) $item->quantity,
                $item->unit_price,
                $unitCogs,
                $totalRevenue,
                $totalCogs,
                $profit,
                $margin
            );
        }

        return response($csvData, 200, [
            'Content-Type' => 'text/csv',
            'Content-Disposition' => 'attachment; filename="item_cogs_report_' . $startDate . '_to_' . $endDate . '.csv"',
        ]);
    }

    /**
     * Get transaction count statistics (individual transactions)
     */
    public function transactionStats(Request $request)
    {
        $groupBy = $request->get('group_by', 'day');
        $endDate = $request->get('end_date', date('Y-m-d'));
        
        // Calculate start date based on group_by
        $endDateTime = $endDate . ' 23:59:59';
        
        if ($groupBy === 'month') {
            $startDate = date('Y-m-01', strtotime($endDate));
        } elseif ($groupBy === 'week') {
            // Get Monday of current week (or the week containing the selected end date)
            $timestamp = strtotime($endDate);
            $dayOfWeek = date('N', $timestamp); // 1 (Monday) to 7 (Sunday)
            $mondayTimestamp = strtotime("-" . ($dayOfWeek - 1) . " days", $timestamp);
            $startDate = date('Y-m-d', $mondayTimestamp);
        } else {
            $startDate = $endDate;
        }

        $startDateTime = $startDate . ' 00:00:00';

        try {
            if ($groupBy === 'month') {
                // For month view, show daily summary
                $transactions = Sale::whereBetween('created_at', [$startDateTime, $endDateTime])
                    ->select(
                        DB::raw("date(created_at) as date"),
                        DB::raw('COUNT(*) as transaction_count'),
                        DB::raw('SUM(total_amount) as total_amount')
                    )
                    ->groupBy(DB::raw("date(created_at)"))
                    ->orderBy('date', 'ASC')
                    ->get()
                    ->map(function ($item) {
                        return [
                            'date' => $item->date,
                            'display' => \Carbon\Carbon::parse($item->date)->format('M d, Y'),
                            'day_of_week' => \Carbon\Carbon::parse($item->date)->format('l'),
                            'transaction_count' => (int) $item->transaction_count,
                            'total_amount' => (float) $item->total_amount,
                        ];
                    });
            } elseif ($groupBy === 'week') {
                // For week view, show ONE summary for the entire week
                $weekSummary = Sale::whereBetween('created_at', [$startDateTime, $endDateTime])
                    ->select(
                        DB::raw('COUNT(*) as transaction_count'),
                        DB::raw('SUM(total_amount) as total_amount')
                    )
                    ->first();

                $transactions = collect([
                    [
                        'display' => \Carbon\Carbon::parse($startDate)->format('M d') . ' - ' . \Carbon\Carbon::parse($endDate)->format('M d, Y'),
                        'day_of_week' => 'Weekly Summary',
                        'transaction_count' => (int) $weekSummary->transaction_count,
                        'total_amount' => (float) $weekSummary->total_amount,
                    ]
                ]);
            } else {
                // For day view, show individual transactions in ascending order (oldest first)
                $transactions = Sale::with(['paymentMethod', 'user'])
                    ->whereBetween('created_at', [$startDateTime, $endDateTime])
                    ->orderBy('created_at', 'ASC') // Ascending - oldest first
                    ->get()
                    ->map(function ($sale) {
                        $customerName = 'Walk-in Customer';
                        if ($sale->customer_name) {
                            $customerName = $sale->customer_name;
                        } elseif ($sale->customer) {
                            $customerName = $sale->customer->name;
                        }

                        $isHotel = !is_null($sale->room_number) || ($sale->paymentMethod && $sale->paymentMethod->name === 'Hotel');

                        return [
                            'id' => $sale->id,
                            'txn_number' => $sale->txn_number ?? 'TXN-' . $sale->id,
                            'customer_name' => $customerName,
                            'total_amount' => (float) $sale->total_amount,
                            'payment_method' => $sale->paymentMethod ? $sale->paymentMethod->name : 'Cash',
                            'status' => $sale->status,
                            'created_at' => $sale->created_at->toISOString(),
                            'is_hotel' => $isHotel,
                        ];
                    });
            }

            return response()->json([
                'stats' => $transactions,
                'filters' => [
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                    'group_by' => $groupBy,
                ],
            ]);
        } catch (\Exception $e) {
            \Log::error('Transaction Stats Error: ' . $e->getMessage());
            return response()->json([
                'stats' => [],
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Get recent transactions for selected date range
     */
    private function getRecentTransactions($startDateTime, $endDateTime)
    {
        $recentSalesQuery = Sale::with(['customer', 'paymentMethod', 'user'])
            ->withCount('saleItems')
            ->whereBetween('created_at', [$startDateTime, $endDateTime])
            ->orderBy('created_at', 'desc')
            ->limit(50);

        $recentSales = $recentSalesQuery->get();

        return $recentSales->map(function ($sale) {
            $itemsCount = (int) ($sale->sale_items_count ?? 0);

            $customerName = 'Walk-in Customer';
            if ($sale->customer_name) {
                $customerName = $sale->customer_name;
            } elseif ($sale->customer) {
                $customerName = $sale->customer->name;
            }

            if ($sale->room_number || ($sale->paymentMethod && $sale->paymentMethod->name === 'Hotel')) {
                $customerName = '[HOTEL] ' . $customerName;
            }

            return [
                'id' => $sale->id,
                'txn_number' => $sale->txn_number,
                'order_number' => $sale->order_number,
                'customer_name' => $customerName,
                'room_number' => $sale->room_number,
                'total_amount' => (float) $sale->total_amount,
                'status' => $sale->status,
                'order_type' => $sale->order_type,
                'payment_method' => $sale->paymentMethod ? $sale->paymentMethod->name : 'Unknown',
                'cashier_name' => optional($sale->user)->name,
                'items_count' => $itemsCount,
                'created_at' => $sale->created_at->toISOString(),
                'is_hotel' => !is_null($sale->room_number) || ($sale->paymentMethod && $sale->paymentMethod->name === 'Hotel'),
            ];
        });
    }

    /**
     * Get sales records for the date range
     */
    private function getSalesRecords($startDateTime, $endDateTime)
    {
        try {
            $sales = Sale::with(['customer', 'paymentMethod', 'user', 'saleItems.item'])
                ->whereBetween('created_at', [$startDateTime, $endDateTime])
                ->orderBy('created_at', 'desc')
                ->get();

            return $sales->map(function ($sale) {
                $customerName = 'Walk-in Customer';
                if ($sale->customer_name) {
                    $customerName = $sale->customer_name;
                } elseif ($sale->customer) {
                    $customerName = $sale->customer->name;
                }

                $isHotel = !is_null($sale->room_number) || ($sale->paymentMethod && $sale->paymentMethod->name === 'Hotel');
                $isPersonal = $sale->customer_name && strpos($sale->customer_name, '[PERSONAL]') !== false;

                $itemsList = $sale->saleItems->map(function ($saleItem) {
                    $quantity = $saleItem->quantity ?? ($saleItem->pivot ? $saleItem->pivot->quantity : 1);
                    $itemName = $saleItem->item ? $saleItem->item->name : ($saleItem->name ?? 'Unknown Item');
                    return $quantity . 'x ' . $itemName;
                })->join(', ');

                $itemsCount = $sale->saleItems->sum('quantity');
                
                // Prepare items array for receipt
                $items = $sale->saleItems->map(function ($saleItem) {
                    return [
                        'name' => $saleItem->item ? $saleItem->item->name : ($saleItem->name ?? 'Unknown Item'),
                        'quantity' => $saleItem->quantity ?? ($saleItem->pivot ? $saleItem->pivot->quantity : 1),
                        'unit_price' => (float) ($saleItem->pivot ? $saleItem->pivot->unit_price : ($saleItem->unit_price ?? 0)),
                    ];
                })->toArray();

                return [
                    'id' => $sale->id,
                    'or_number' => $sale->or_number,
                    'invoice_number' => $sale->invoice_number ?? $sale->txn_number ?? 'TXN-' . $sale->id,
                    'sale_date' => $sale->created_at->format('Y-m-d'),
                    'sale_time' => $sale->created_at->format('h:i A'),
                    'customer_name' => $customerName,
                    'room_number' => $sale->room_number,
                    'cashier_name' => optional($sale->user)->name ?? 'Unknown',
                    'items_list' => $itemsList,
                    'items' => $items,
                    'items_count' => $itemsCount,
                    'final_amount' => (float) $sale->total_amount,
                    'discount_amount' => (float) ($sale->discount_amount ?? 0),
                    'payment_method' => $sale->paymentMethod ? $sale->paymentMethod->name : 'Cash',
                    'status' => $sale->status,
                    'is_hotel' => $isHotel,
                    'is_personal' => $isPersonal,
                    'created_at' => $sale->created_at->toISOString(),
                ];
            });
        } catch (\Exception $e) {
            \Log::error('Sales Records Error: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get payment methods breakdown
     */
    private function getPaymentMethodsBreakdown($startDateTime, $endDateTime)
    {
        try {
            if (!Schema::hasTable('payment_methods')) {
                return [];
            }

            return Sale::whereBetween('sales.created_at', [$startDateTime, $endDateTime])
                ->join('payment_methods', 'sales.payment_method_id', '=', 'payment_methods.id')
                ->select(
                    'payment_methods.name',
                    DB::raw('COUNT(*) as count'),
                    DB::raw('SUM(sales.total_amount) as total_value')
                )
                ->groupBy('payment_methods.id', 'payment_methods.name')
                ->get()
                ->map(function ($item) {
                    return [
                        'name' => $item->name,
                        'count' => (int) $item->count,
                        'value' => (float) $item->total_value,
                    ];
                });
        } catch (\Exception $e) {
            \Log::error('Payment Methods Error: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get order types breakdown
     */
    private function getOrderTypesBreakdown($startDateTime, $endDateTime)
    {
        try {
            $sales = Sale::whereBetween('created_at', [$startDateTime, $endDateTime])->get();

            $orderTypes = [];

            foreach ($sales as $sale) {
                $type = 'dine_in';
                $isHotel = !is_null($sale->room_number) || ($sale->paymentMethod && $sale->paymentMethod->name === 'Hotel');
                $isPersonal = $sale->customer_name && strpos($sale->customer_name, '[PERSONAL]') !== false;

                if ($isHotel) {
                    $type = 'hotel';
                } elseif ($isPersonal) {
                    $type = 'personal';
                } elseif ($sale->order_type) {
                    $type = $sale->order_type;
                }

                $typeLabels = [
                    'dine_in' => 'Dine In',
                    'takeout' => 'Takeout',
                    'delivery' => 'Delivery',
                    'hotel' => 'Hotel',
                    'personal' => 'Personal'
                ];

                $typeName = $typeLabels[$type] ?? ucfirst($type);

                if (!isset($orderTypes[$typeName])) {
                    $orderTypes[$typeName] = ['name' => $typeName, 'count' => 0, 'value' => 0];
                }

                $orderTypes[$typeName]['count']++;
                $orderTypes[$typeName]['value'] += (float) $sale->total_amount;
            }

            return collect(array_values($orderTypes));
        } catch (\Exception $e) {
            \Log::error('Order Types Error: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get stock alerts (low stock items)
     */
    private function getStockAlerts()
    {
        try {
            if (!Schema::hasTable('ingredients')) {
                return [];
            }

            return DB::table('ingredients')
                ->whereColumn('quantity', '<=', 'min_stock')
                ->select('id', 'name', 'quantity', 'min_stock', 'unit')
                ->limit(10)
                ->get()
                ->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'name' => $item->name,
                        'quantity' => (float) $item->quantity,
                        'min_stock' => (float) $item->min_stock,
                        'unit' => $item->unit,
                    ];
                });
        } catch (\Exception $e) {
            \Log::error('Stock Alerts Error: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get expenses data
     */
    private function getExpensesData($startDateTime, $endDateTime)
    {
        // Return empty array if expenses table doesn't exist or doesn't have required columns
        if (!Schema::hasTable('expenses')) {
            return [];
        }

        try {
            $schema = DB::getDoctrineSchemaManager();
            $columns = $schema->listTableColumns('expenses');
            
            // Check if required columns exist
            if (!isset($columns['amount']) && !isset($columns['total'])) {
                return [];
            }

            $amountColumn = isset($columns['amount']) ? 'amount' : 'total';
            $dateColumn = isset($columns['date']) ? 'date' : (isset($columns['created_at']) ? 'created_at' : null);

            if (!$dateColumn) {
                return [];
            }

            return DB::table('expenses')
                ->whereBetween($dateColumn, [$startDateTime, $endDateTime])
                ->select(
                    DB::raw("date($dateColumn) as date"),
                    DB::raw("SUM($amountColumn) as total_expenses")
                )
                ->groupBy(DB::raw("date($dateColumn)"))
                ->orderBy('date')
                ->get()
                ->map(function ($item) {
                    return [
                        'date' => $item->date,
                        'total_expenses' => (float) $item->total_expenses,
                    ];
                });
        } catch (\Exception $e) {
            \Log::error('Expenses Data Error: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * Get top selling items
     */
    private function getTopSellingItems($startDateTime, $endDateTime)
    {
        if (!Schema::hasTable('sale_items')) {
            return [];
        }

        try {
            return DB::table('sale_items')
                ->join('sales', 'sale_items.sale_id', '=', 'sales.id')
                ->join('items', 'sale_items.item_id', '=', 'items.id')
                ->leftJoin('categories', 'items.category_id', '=', 'categories.id')
                ->whereBetween('sales.created_at', [$startDateTime, $endDateTime])
                ->where('sales.status', 'completed')
                ->select(
                    'items.id',
                    'items.name',
                    'categories.name as category',
                    DB::raw('SUM(COALESCE(sale_items.quantity, 0)) as total_quantity'),
                    DB::raw('SUM(COALESCE(sale_items.quantity, 0) * COALESCE(sale_items.unit_price, 0)) as total_revenue'),
                    DB::raw('AVG(COALESCE(sale_items.unit_price, 0)) as avg_price')
                )
                ->groupBy('items.id', 'items.name', 'categories.name')
                ->orderBy('total_quantity', 'DESC')
                ->limit(10)
                ->get()
                ->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'name' => $item->name,
                        'category' => $item->category ?? 'N/A',
                        'total_quantity' => (int) $item->total_quantity,
                        'total_revenue' => (float) $item->total_revenue,
                        'avg_price' => (float) $item->avg_price,
                    ];
                });
        } catch (\Exception $e) {
            \Log::error('Top Selling Items Error: ' . $e->getMessage());
            return [];
        }
    }
}

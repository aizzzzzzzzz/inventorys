<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\Item;
use App\Models\IngredientStock;
use App\Models\InventoryItem;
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
        $startDate = $request->get('start_date', date('Y-m-01'));
        $endDate = $request->get('end_date', date('Y-m-d'));

        // ========== KEY METRICS ==========
        $metrics = $this->calculateKeyMetrics($startDate, $endDate);

        // ========== REVENUE VS COGS CHART DATA ==========
        $revenueVsCogsData = $this->getRevenueVsCogsData($startDate, $endDate);

        // ========== PROFIT MARGIN TREND ==========
        $profitMarginTrend = $this->getProfitMarginTrend($startDate, $endDate);

        // ========== TOP PERFORMING ITEMS (BY PROFIT) ==========
        $topItems = $this->getTopPerformingItems($startDate, $endDate, 10);

        // ========== INVENTORY VALUATION ==========
        $inventoryValuation = $this->calculateInventoryValuation();

        return Inertia::render('Admin/Reports', [
            'metrics' => $metrics,
            'revenueVsCogsData' => $revenueVsCogsData,
            'profitMarginTrend' => $profitMarginTrend,
            'topItems' => $topItems,
            'inventoryValuation' => $inventoryValuation,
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

        return [
            'total_revenue' => round($totalRevenue, 2),
            'total_cogs' => round($totalCOGS, 2),
            'gross_profit' => round($grossProfit, 2),
            'profit_margin' => round($profitMargin, 2),
            'total_orders' => $totalOrders,
            'average_order_value' => round($averageOrderValue, 2),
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
    private function calculateInventoryValuation()
    {
        // Check if inventory_items table exists
        if (!Schema::hasTable('inventory_items')) {
            return [
                'items' => [],
                'summary' => [
                    'total_valuation' => 0,
                    'total_items' => 0,
                    'total_skus' => 0,
                ],
            ];
        }

        $items = InventoryItem::query()
            ->leftJoin('categories', 'inventory_items.category_id', '=', 'categories.id')
            ->select(
                'inventory_items.id',
                'inventory_items.name',
                'inventory_items.quantity',
                'inventory_items.unit',
                'inventory_items.cost_per_unit',
                'categories.name as category_name',
                DB::raw('inventory_items.quantity * inventory_items.cost_per_unit as total_value')
            )
            ->where('inventory_items.quantity', '>', 0)
            ->orderBy('total_value', 'DESC')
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
        $inventoryValuation = $this->calculateInventoryValuation();

        return Inertia::render('Admin/Reports/InventoryValuation', [
            'items' => $inventoryValuation['items'],
            'summary' => $inventoryValuation['summary'],
            'filters' => [
                'category_id' => $categoryId,
            ],
        ]);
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
}

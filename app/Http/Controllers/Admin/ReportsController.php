<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\Expense;
use App\Models\Item;
use App\Models\IngredientStock;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Carbon\Carbon;

class ReportsController extends Controller
{
    public function index(Request $request)
    {
        // Date range for reports (default to current month)
        $startDate = $request->get('start_date', date('Y-m-01'));
        $endDate = $request->get('end_date', date('Y-m-d'));
        $taxExpr = Schema::hasColumn('sales', 'vat_amount')
            ? 'COALESCE(vat_amount, 0)'
            : (Schema::hasColumn('sales', 'tax_amount') ? 'COALESCE(tax_amount, 0)' : '0');
        $discountExpr = Schema::hasColumn('sales', 'discount_amount')
            ? 'COALESCE(discount_amount, 0)'
            : '0';
        $subtotalExpr = Schema::hasColumn('sales', 'subtotal')
            ? 'COALESCE(subtotal, total_amount)'
            : 'COALESCE(total_amount, 0)';

        // 1. SALES REPORT - database agnostic date aggregation
        $salesData = Sale::select(
                DB::raw("date(created_at) as date"),
                DB::raw("COUNT(*) as orders"),
                DB::raw("SUM(COALESCE(total_amount, 0)) as revenue"),
                DB::raw("SUM({$subtotalExpr}) as subtotal"),
                DB::raw("SUM({$taxExpr}) as taxes"),
                DB::raw("SUM({$discountExpr}) as discounts")
            )
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $startDate)
            ->whereDate('created_at', '<=', $endDate)
            ->groupBy(DB::raw("date(created_at)"))
            ->orderBy('date', 'DESC')
            ->get();

        // 2. EXPENSES REPORT - For SQLite we need to handle differently
        // First get all expenses in the date range
        $expenses = Expense::whereDate('date', '>=', $startDate)
            ->whereDate('date', '<=', $endDate)
            ->get();
        
        // Group them manually by date
        $expensesData = $expenses->groupBy(function ($expense) {
            return Carbon::parse($expense->date)->format('Y-m-d');
        })->map(function ($dayExpenses, $date) {
            return [
                'date' => $date,
                'total_expenses' => $dayExpenses->sum('amount'),
                'expense_count' => $dayExpenses->count(),
            ];
        })->values()->sortByDesc('date');

        // 3. SALES RECORDS (Detailed Sales Data)
        $salesRecordsData = Sale::with(['customer', 'paymentMethod', 'user'])
            ->withCount('saleItems')
            ->where('status', 'completed')
            ->whereDate('created_at', '>=', $startDate)
            ->whereDate('created_at', '<=', $endDate)
            ->orderBy('created_at', 'DESC')
            ->get()
            ->map(function ($sale) {
                $taxAmount = (float) ($sale->vat_amount ?? $sale->tax_amount ?? 0);
                $discountAmount = (float) ($sale->discount_amount ?? 0);
                $finalAmount = (float) ($sale->total_amount ?? 0);
                $itemsCount = (int) ($sale->sale_items_count ?? 0);

                return [
                    'id' => $sale->id,
                    'txn_number' => $sale->txn_number,
                    'sale_date' => $sale->created_at->format('Y-m-d'),
                    'sale_time' => $sale->created_at->format('H:i:s'),
                    'customer_name' => $sale->customer_name ?: ($sale->customer?->name ?: 'Walk-in Customer'),
                    'cashier_name' => $sale->user?->name ?: 'No cashier',
                    'cashier_role' => $sale->user?->role,
                    'order_type' => $sale->order_type,
                    'room_number' => $sale->room_number,
                    'is_hotel' => !empty($sale->room_number) || $sale->paymentMethod?->name === 'Hotel',
                    'is_personal' => str_contains((string) $sale->customer_name, '[PERSONAL]'),
                    'items_count' => $itemsCount,
                    'items_list' => $itemsCount > 0 ? $itemsCount . ' items' : 'No items',
                    'total_amount' => (float) $sale->total_amount,
                    'tax_amount' => $taxAmount,
                    'discount_amount' => $discountAmount,
                    'final_amount' => $finalAmount,
                    'payment_method' => $sale->paymentMethod?->name,
                    'status' => $sale->status,
                    'invoice_number' => 'INV-' . str_pad($sale->id, 6, '0', STR_PAD_LEFT),
                ];
            });

        // 4. Most sold items
        $topItems = Item::select(
                'items.id',
                'items.name',
                DB::raw('SUM(sale_items.quantity) as total_quantity'),
                DB::raw('SUM(sale_items.total_price) as total_revenue'),
                DB::raw('AVG(sale_items.unit_price) as avg_price')
            )
            ->join('sale_items', 'items.id', '=', 'sale_items.item_id')
            ->join('sales', 'sale_items.sale_id', '=', 'sales.id')
            ->where('sales.status', 'completed')
            ->whereDate('sales.created_at', '>=', $startDate)
            ->whereDate('sales.created_at', '<=', $endDate)
            ->groupBy('items.id', 'items.name')
            ->orderByDesc('total_quantity')
            ->orderByDesc('total_revenue')
            ->limit(15)
            ->get();

        // 5. Stock alerts (aggregated from ingredient_stocks for shared inventory)
        $stockAlerts = collect();
        if (Schema::hasTable('ingredient_stocks')) {
            $stockAlerts = IngredientStock::select(
                    'ingredient_id',
                    DB::raw('SUM(quantity) as quantity'),
                    DB::raw('SUM(min_stock) as min_stock')
                )
                ->with('ingredient:id,name,unit')
                ->groupBy('ingredient_id')
                ->havingRaw('SUM(quantity) <= SUM(min_stock)')
                ->orderByRaw('(SUM(min_stock) - SUM(quantity)) DESC')
                ->get()
                ->map(function ($row) {
                    return [
                        'name' => optional($row->ingredient)->name,
                        'quantity' => (float) ($row->quantity ?? 0),
                        'min_stock' => (float) ($row->min_stock ?? 0),
                        'unit' => optional($row->ingredient)->unit,
                    ];
                })
                ->values();
        }

        // Calculate totals
        $totalRevenue = $salesData->sum('revenue');
        $totalOrders = $salesData->sum('orders');
        $avgOrderValue = $totalOrders > 0 ? $totalRevenue / $totalOrders : 0;
        $totalExpenses = $expensesData->sum('total_expenses');
        $netProfit = $totalRevenue - $totalExpenses;
        $profitMargin = $totalRevenue > 0 ? ($netProfit / $totalRevenue) * 100 : 0;

        // Calculate sales records totals
        $salesRecordsTotal = $salesRecordsData->sum('final_amount');
        $salesRecordsCount = $salesRecordsData->count();
        $avgSaleAmount = $salesRecordsCount > 0 ? $salesRecordsTotal / $salesRecordsCount : 0;

        // ── TC (Transaction Count) averages ──────────────────────────────────────
        // Today's TC
        $todayTC = (int) Sale::where('status', 'completed')
            ->whereDate('created_at', now()->format('Y-m-d'))
            ->count();

        // Avg TC per day = total orders / number of distinct days that had sales
        $daysWithSales = $salesData->count();
        $avgTcPerDay = $daysWithSales > 0 ? round($totalOrders / $daysWithSales, 1) : 0;

        // Group daily sales by month, then average monthly TC
        $monthlyTC = $salesData->groupBy(function ($row) {
            return Carbon::parse($row->date)->format('Y-m');
        })->map(fn($rows) => $rows->sum('orders'));
        $avgTcPerMonth = $monthlyTC->count() > 0
            ? round($monthlyTC->avg(), 1)
            : 0;

        // Avg TC per year = project from the monthly average × 12
        $avgTcPerYear = round($avgTcPerMonth * 12, 0);

        // Daily TC breakdown for the selected period (for the table)
        $dailyTcBreakdown = $salesData->map(fn($row) => [
            'date'   => $row->date,
            'tc'     => (int) $row->orders,
            'revenue'=> (float) $row->revenue,
        ])->sortByDesc('date')->values();

        return Inertia::render('Admin/Reports', [
            'salesData' => $salesData,
            'expensesData' => $expensesData,
            'salesRecordsData' => $salesRecordsData,
            'topItems' => $topItems,
            'stockAlerts' => $stockAlerts,
            'startDate' => $startDate,
            'endDate' => $endDate,
            'dailyTcBreakdown' => $dailyTcBreakdown,
            'totals' => [
                'revenue' => $totalRevenue,
                'orders' => $totalOrders,
                'avgOrderValue' => $avgOrderValue,
                'expenses' => $totalExpenses,
                'netProfit' => $netProfit,
                'profitMargin' => $profitMargin,
                'salesRecordsTotal' => $salesRecordsTotal,
                'salesRecordsCount' => $salesRecordsCount,
                'avgSaleAmount' => $avgSaleAmount,
                'todayTC' => $todayTC,
                'avgTcPerDay' => $avgTcPerDay,
                'avgTcPerMonth' => $avgTcPerMonth,
                'avgTcPerYear' => $avgTcPerYear,
            ]
        ]);
    }
}

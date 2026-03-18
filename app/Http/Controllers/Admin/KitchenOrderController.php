<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Sale;
use App\Models\SaleItem;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class KitchenOrderController extends Controller
{
    /**
     * Display the Kitchen Order Monitor screen
     */
    public function index(Request $request)
    {
        $dateFilter = $request->get('date', now()->format('Y-m-d'));
        
        // Get orders with kitchen items
        $orders = $this->kitchenSalesQuery()
            ->with(['saleItems.kitchenItem.category', 'customer', 'paymentMethod'])
            ->whereIn('status', ['pending', 'preparing', 'ready', 'completed'])
            ->whereDate('created_at', $dateFilter)
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function($order) {
                // Get only kitchen items
                $kitchenItems = [];
                foreach ($order->saleItems as $item) {
                    if ($this->isKitchenSaleItem($item)) {
                        $kitchenItems[] = [
                            'id' => $item->id,
                            'name' => $item->item_name,
                            'quantity' => $item->quantity,
                            'kitchen_status' => $item->kitchen_status ?? 'pending',
                            'notes' => $this->cleanNotes($item->special_instructions),
                        ];
                    }
                }

                $isHotel = $order->paymentMethod && $order->paymentMethod->name === 'Hotel';

                return [
                    'id' => $order->id,
                    'order_number' => 'ORD-' . str_pad($order->id, 5, '0', STR_PAD_LEFT),
                    'order_type' => $order->order_type ?? 'takeout',
                    'customer_name' => $order->customer_name ?? 'Walk-in Customer',
                    'is_hotel' => $isHotel,
                    'payment_method_name' => $order->paymentMethod ? $order->paymentMethod->name : null,
                    'room_number' => $order->room_number ?? null,
                    'created_at' => $order->created_at->toIso8601String(),
                    'status' => $order->status,
                    'kitchen_status' => $this->getKitchenStatus($kitchenItems),
                    'items' => $kitchenItems,
                    'item_count' => count($kitchenItems),
                    'notes' => $order->notes,
                ];
            })
            ->filter(function($order) {
                return $order['item_count'] > 0;
            })
            ->values();

        return Inertia::render('Admin/Kitchen', [
            'orders' => $orders,
            'hasNewOrder' => false,
            'stats' => [
                'pending' => $orders->where('kitchen_status', 'pending')->count(),
                'preparing' => $orders->where('kitchen_status', 'preparing')->count(),
                'ready' => $orders->where('kitchen_status', 'ready')->count(),
                'completed' => $orders->where('kitchen_status', 'completed')->count(),
            ],
        ]);
    }

    /**
     * Check for new kitchen orders (polling endpoint)
     */
    public function checkNewOrders(Request $request)
    {
        $since = $request->get('since', now()->subMinutes(5)->timestamp);
        $sinceDateTime = date('Y-m-d H:i:s', $since);
        $dateFilter = $request->get('date', now()->format('Y-m-d'));
        
        // Get all kitchen orders for the date
        $orders = $this->kitchenSalesQuery()
            ->with(['saleItems.kitchenItem.category', 'customer', 'paymentMethod'])
            ->whereIn('status', ['pending', 'preparing', 'ready', 'completed'])
            ->whereDate('created_at', $dateFilter)
            ->orderBy('created_at', 'asc')
            ->get()
            ->map(function($order) {
                $kitchenItems = [];
                foreach ($order->saleItems as $item) {
                    if ($this->isKitchenSaleItem($item)) {
                        $kitchenItems[] = [
                            'id' => $item->id,
                            'name' => $item->item_name,
                            'quantity' => $item->quantity,
                            'kitchen_status' => $item->kitchen_status ?? 'pending',
                            'notes' => $this->cleanNotes($item->special_instructions),
                        ];
                    }
                }

                return [
                    'id' => $order->id,
                    'order_number' => 'ORD-' . str_pad($order->id, 5, '0', STR_PAD_LEFT),
                    'order_type' => $order->order_type ?? 'takeout',
                    'customer_name' => $order->customer_name ?? 'Walk-in Customer',
                    'is_hotel' => $order->paymentMethod && $order->paymentMethod->name === 'Hotel',
                    'room_number' => $order->room_number ?? null,
                    'created_at' => $order->created_at->toIso8601String(),
                    'status' => $order->status,
                    'kitchen_status' => $this->getKitchenStatus($kitchenItems),
                    'items' => $kitchenItems,
                    'item_count' => count($kitchenItems),
                ];
            })
            ->filter(function($order) {
                return $order['item_count'] > 0;
            })
            ->values();

        return response()->json([
            'success' => true,
            'orders' => $orders,
            'timestamp' => now()->timestamp,
        ]);
    }

    /**
     * Start preparing an order
     */
    public function startPreparing(Request $request, Sale $order)
    {
        DB::beginTransaction();
        try {
            // Update kitchen items to preparing
            foreach ($order->saleItems as $item) {
                if ($this->isKitchenSaleItem($item)) {
                    $item->update(['kitchen_status' => 'preparing']);
                }
            }
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => "Order #{$order->id} started preparing"
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 500);
        }
    }

    /**
     * Mark order as ready
     */
    public function markReady(Request $request, Sale $order)
    {
        DB::beginTransaction();
        try {
            foreach ($order->saleItems as $item) {
                if ($this->isKitchenSaleItem($item)) {
                    $item->update(['kitchen_status' => 'ready']);
                }
            }
            
            DB::commit();
            
            return response()->json([
                'success' => true,
                'message' => "Order #{$order->id} is ready"
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'success' => false,
                'message' => $e->getMessage()
            ], 500);
        }
    }

    /**
     * Get sales that have kitchen items
     */
    private function kitchenSalesQuery()
    {
        return Sale::query()->whereHas('saleItems', function ($query) {
            $query->whereNotNull('kitchen_item_id')
                  ->orWhereNotNull('kitchen_status');
        });
    }

    /**
     * Check if a sale item is a kitchen item
     */
    private function isKitchenSaleItem(SaleItem $item): bool
    {
        return !is_null($item->kitchen_item_id) || !is_null($item->kitchen_status);
    }

    /**
     * Get overall kitchen status for an order
     */
    private function getKitchenStatus($items)
    {
        if (empty($items)) return 'pending';
        
        $statuses = array_column($items, 'kitchen_status');
        if (count(array_unique($statuses)) === 1) return $statuses[0];
        
        if (in_array('pending', $statuses)) return 'pending';
        if (in_array('preparing', $statuses)) return 'preparing';
        if (in_array('ready', $statuses)) return 'ready';
        
        return 'completed';
    }

    /**
     * Clean notes from special instructions
     */
    private function cleanNotes($instructions)
    {
        if (empty($instructions)) return null;
        
        // Remove size and temperature markers
        $cleaned = preg_replace('/\[size:[^\]]+\]/', '', $instructions);
        $cleaned = preg_replace('/\[temp:[^\]]+\]/', '', $cleaned);
        $cleaned = preg_replace('/\[variant:[^\]]+\]/', '', $cleaned);
        
        return trim($cleaned) ?: null;
    }
}
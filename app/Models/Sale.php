<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Sale extends Model
{
    use HasFactory;

    protected $fillable = [
        'customer_id',
        'user_id',
        'subtotal',
        'tax_amount',
        'discount_amount',
        'service_charge_amount',
        'total_amount',
        'status',
        'kitchen_status',
        'kitchen_kitchen_status',
        'resto_kitchen_status',
        'order_type',
        'people_count',
        'cards_presented',
        'payment_method_id',
        'paid_at',
        'notes',
        'customer_name',
        'customer_phone',
        'customer_address',
        'room_number',
        'discount_type',
        'discount_value',
        'cash_received',
        'change_due',
        'vatable_total',
        'vat_exempt_total',
        'zero_rated_total',
        'vat_amount',
        'txn_date',
        'txn_sequence',
        'txn_number',
    ];

    protected $casts = [
        'subtotal' => 'decimal:2',
        'tax_amount' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'service_charge_amount' => 'decimal:2',
        'total_amount' => 'decimal:2',
        'cash_received' => 'decimal:2',
        'change_due' => 'decimal:2',
        'paid_at' => 'datetime',
        'people_count' => 'integer',
        'cards_presented' => 'integer',
        'vatable_total' => 'decimal:2',
        'vat_exempt_total' => 'decimal:2',
        'zero_rated_total' => 'decimal:2',
        'vat_amount' => 'decimal:2',
        'txn_date' => 'date',
        'txn_sequence' => 'integer',
    ];

    // ========== RELATIONSHIPS ==========
    
    public function customer()
    {
        return $this->belongsTo(Customer::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function paymentMethod()
    {
        return $this->belongsTo(PaymentMethod::class);
    }

    public function saleItems()
    {
        return $this->hasMany(SaleItem::class);
    }

    public function items()
    {
        return $this->belongsToMany(Item::class, 'sale_items')
            ->withPivot('quantity', 'unit_price', 'total_price')
            ->withTimestamps();
    }

    // ========== SCOPES ==========
    
    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    public function scopeReady($query)
    {
        return $query->where('status', 'ready');
    }

    public function scopeCompleted($query)
    {
        return $query->where('status', 'completed');
    }

    public function scopeDineIn($query)
    {
        return $query->where('order_type', 'dine_in');
    }

    // ========== HELPERS ==========
    
    public function getFormattedTotalAttribute()
    {
        return '₱' . number_format($this->total_amount, 2);
    }

    public function getOrderNumberAttribute()
    {
        return 'ORD-' . str_pad($this->id, 6, '0', STR_PAD_LEFT);
    }

    public function getTxnNumberAttribute($value)
    {
        if (!empty($value)) {
            return $value;
        }

        if (!$this->txn_date || !$this->txn_sequence) {
            return null;
        }

        return sprintf(
            'TXN-%s-%03d',
            $this->txn_date->format('Ymd'),
            (int) $this->txn_sequence
        );
    }
}

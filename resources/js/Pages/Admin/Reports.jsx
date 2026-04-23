// Reports.jsx
import React, { useState, useEffect } from 'react';
import { Head, router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import {
    Calendar,
    ChevronDown,
    RefreshCw,
    Download,
    TrendingUp,
    DollarSign,
    ShoppingBag,
    Package,
    BarChart3,
    FileText,
    X
} from 'lucide-react';

// Format currency in Philippine Peso
const formatPeso = (amount) => {
    if (amount === null || amount === undefined) return '₱0.00';
    return `₱${parseFloat(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
};

// Format number with commas
const formatNumber = (num) => {
    if (num === null || num === undefined) return '0';
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

// Date range options
const dateRangeOptions = [
    { value: 'today', label: 'Today', icon: Calendar },
    { value: 'yesterday', label: 'Yesterday', icon: Calendar },
    { value: 'this_week', label: 'This Week', icon: Calendar },
    { value: 'last_week', label: 'Last Week', icon: Calendar },
    { value: 'this_month', label: 'This Month', icon: Calendar },
    { value: 'last_month', label: 'Last Month', icon: Calendar },
    { value: 'custom', label: 'Custom Range', icon: Calendar },
];

// CreditCard icon component
const CreditCard = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <rect width="20" height="14" x="2" y="5" rx="2" />
        <line x1="2" x2="22" y1="10" y2="10" />
    </svg>
);

export default function Reports({ 
    auth, 
    stats = {},
    salesData = [],
    topItems = [],
    paymentMethods = [],
    orderTypes = [],
    filters = {} 
}) {
    const [dateRange, setDateRange] = useState(filters?.range || 'today');
    const [customDateFrom, setCustomDateFrom] = useState(filters?.from || '');
    const [customDateTo, setCustomDateTo] = useState(filters?.to || '');
    const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);
    const [showDateDropdown, setShowDateDropdown] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [reportType, setReportType] = useState('sales');
    
    const selectedRangeLabel = dateRangeOptions.find(opt => opt.value === dateRange)?.label || 'Today';
    
    const handleDateRangeChange = (range) => {
        setDateRange(range);
        setShowDateDropdown(false);
        
        if (range === 'custom') {
            setShowCustomDatePicker(true);
        } else {
            router.get('/admin/reports', { 
                range,
                type: reportType
            }, { 
                preserveState: true,
                onStart: () => setIsLoading(true),
                onFinish: () => setIsLoading(false)
            });
        }
    };
    
    const applyCustomDateRange = () => {
        if (customDateFrom && customDateTo) {
            setShowCustomDatePicker(false);
            router.get('/admin/reports', { 
                range: 'custom',
                from: customDateFrom,
                to: customDateTo,
                type: reportType
            }, { 
                preserveState: true,
                onStart: () => setIsLoading(true),
                onFinish: () => setIsLoading(false)
            });
        }
    };
    
    const handleReportTypeChange = (type) => {
        setReportType(type);
        router.get('/admin/reports', { 
            range: dateRange,
            from: customDateFrom,
            to: customDateTo,
            type
        }, { 
            preserveState: true,
            onStart: () => setIsLoading(true),
            onFinish: () => setIsLoading(false)
        });
    };
    
    const handleRefresh = () => {
        router.reload({ 
            only: ['stats', 'salesData', 'topItems', 'paymentMethods', 'orderTypes'],
            onStart: () => setIsLoading(true),
            onFinish: () => setIsLoading(false)
        });
    };
    
    const handleExport = (format = 'pdf') => {
        const params = new URLSearchParams({
            range: dateRange,
            type: reportType,
            format,
            ...(dateRange === 'custom' && { from: customDateFrom, to: customDateTo })
        });
        
        window.open(`/admin/reports/export?${params.toString()}`, '_blank');
    };
    
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (showDateDropdown && !event.target.closest('.relative')) {
                setShowDateDropdown(false);
            }
        };
        
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showDateDropdown]);
    
    const totalRevenue = stats.totalRevenue || 0;
    const totalOrders = stats.totalOrders || 0;
    const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const totalItemsSold = stats.totalItemsSold || 0;
    
    const reportTypeOptions = [
        { value: 'sales', label: 'Sales Report', icon: DollarSign, color: 'blue' },
        { value: 'items', label: 'Items Report', icon: Package, color: 'emerald' },
        { value: 'payments', label: 'Payment Methods', icon: CreditCard, color: 'purple' },
        { value: 'orders', label: 'Order Types', icon: ShoppingBag, color: 'amber' },
    ];

    return (
        <AdminLayout auth={auth}>
            <Head title="Reports" />
            
            {isLoading && (
                <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-xl shadow-2xl">
                        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent mx-auto"></div>
                        <p className="text-sm text-gray-600 mt-3">Loading reports...</p>
                    </div>
                </div>
            )}
            
            <div className="mb-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-xl font-bold text-gray-900 tracking-tight">Reports & Analytics</h1>
                        <p className="text-sm text-gray-400 mt-0.5">Detailed insights and performance metrics</p>
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <button
                                onClick={() => setShowDateDropdown(!showDateDropdown)}
                                className="flex items-center gap-2 px-3.5 py-2 bg-white border border-gray-200 rounded-xl hover:border-gray-300 transition-colors text-sm"
                            >
                                <Calendar className="w-4 h-4 text-gray-500" />
                                <span className="text-sm font-medium text-gray-700">{selectedRangeLabel}</span>
                                <ChevronDown className="w-4 h-4 text-gray-500" />
                            </button>
                            
                            {showDateDropdown && (
                                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-2xl border border-gray-200 z-40 py-1">
                                    {dateRangeOptions.map((option) => (
                                        <button
                                            key={option.value}
                                            onClick={() => handleDateRangeChange(option.value)}
                                            className={`w-full px-4 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2 ${
                                                dateRange === option.value ? 'bg-blue-50 text-blue-600' : 'text-gray-700'
                                            }`}
                                        >
                                            <option.icon className="w-4 h-4" />
                                            {option.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        
                        {showCustomDatePicker && (
                            <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                                <div className="bg-white rounded-xl shadow-2xl p-6 max-w-md w-full">
                                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Date Range</h3>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">From</label>
                                            <input
                                                type="date"
                                                value={customDateFrom}
                                                onChange={(e) => setCustomDateFrom(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">To</label>
                                            <input
                                                type="date"
                                                value={customDateTo}
                                                onChange={(e) => setCustomDateTo(e.target.value)}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                                            />
                                        </div>
                                        <div className="flex gap-3 pt-4">
                                            <button onClick={() => setShowCustomDatePicker(false)} className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50">Cancel</button>
                                            <button onClick={applyCustomDateRange} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Apply</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        
                        <div className="relative group">
                            <button className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors text-sm">
                                <Download className="w-4 h-4" /> Export <ChevronDown className="w-4 h-4" />
                            </button>
                            <div className="absolute right-0 mt-2 w-36 bg-white rounded-xl shadow-2xl border border-gray-200 z-40 py-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                                <button onClick={() => handleExport('pdf')} className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 text-gray-700">📄 Export as PDF</button>
                                <button onClick={() => handleExport('excel')} className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 text-gray-700">📊 Export as Excel</button>
                                <button onClick={() => handleExport('csv')} className="w-full px-4 py-2 text-left text-sm hover:bg-gray-50 text-gray-700">📑 Export as CSV</button>
                            </div>
                        </div>
                        
                        <button onClick={handleRefresh} className="p-2 bg-white border border-gray-200 rounded-xl hover:border-gray-300 transition-colors" title="Refresh">
                            <RefreshCw className="w-4 h-4 text-gray-600" />
                        </button>
                    </div>
                </div>
            </div>
            
            <div className="mb-6">
                <div className="flex bg-gray-100 p-1 rounded-xl w-fit">
                    {reportTypeOptions.map((option) => {
                        const Icon = option.icon;
                        return (
                            <button
                                key={option.value}
                                onClick={() => handleReportTypeChange(option.value)}
                                className={`flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                                    reportType === option.value
                                        ? `bg-white shadow-sm text-${option.color}-600`
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                <Icon className="w-4 h-4" />
                                {option.label}
                            </button>
                        );
                    })}
                </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div className="bg-white rounded-2xl border border-gray-100 p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 bg-blue-50 rounded-xl"><DollarSign className="w-4 h-4 text-blue-600" /></div>
                    </div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Total Revenue</p>
                    <p className="text-2xl font-bold text-gray-900 tracking-tight">{formatPeso(totalRevenue)}</p>
                    <p className="text-xs text-gray-400 mt-2">{selectedRangeLabel}</p>
                </div>
                
                <div className="bg-white rounded-2xl border border-gray-100 p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 bg-emerald-50 rounded-xl"><ShoppingBag className="w-4 h-4 text-emerald-600" /></div>
                    </div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Total Orders</p>
                    <p className="text-2xl font-bold text-gray-900 tracking-tight">{formatNumber(totalOrders)}</p>
                    <p className="text-xs text-gray-400 mt-2">{selectedRangeLabel}</p>
                </div>
                
                <div className="bg-white rounded-2xl border border-gray-100 p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 bg-purple-50 rounded-xl"><TrendingUp className="w-4 h-4 text-purple-600" /></div>
                    </div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Avg Order Value</p>
                    <p className="text-2xl font-bold text-gray-900 tracking-tight">{formatPeso(averageOrderValue)}</p>
                    <p className="text-xs text-gray-400 mt-2">Per order</p>
                </div>
                
                <div className="bg-white rounded-2xl border border-gray-100 p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 bg-amber-50 rounded-xl"><Package className="w-4 h-4 text-amber-600" /></div>
                    </div>
                    <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Items Sold</p>
                    <p className="text-2xl font-bold text-gray-900 tracking-tight">{formatNumber(totalItemsSold)}</p>
                    <p className="text-xs text-gray-400 mt-2">{selectedRangeLabel}</p>
                </div>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100">
                        <div className="flex items-center gap-2.5">
                            <BarChart3 className="w-4 h-4 text-gray-400" />
                            <h3 className="text-sm font-semibold text-gray-900">
                                {reportType === 'sales' && 'Daily Sales Overview'}
                                {reportType === 'items' && 'Top Selling Items'}
                                {reportType === 'payments' && 'Payment Method Distribution'}
                                {reportType === 'orders' && 'Order Type Distribution'}
                            </h3>
                        </div>
                    </div>
                    
                    <div className="p-5">
                        {/* SALES REPORT */}
                        {reportType === 'sales' && (
                            <div className="space-y-4">
                                {salesData.length > 0 ? (
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-200">
                                                <th className="pb-3">Date</th>
                                                <th className="pb-3 text-right">Orders</th>
                                                <th className="pb-3 text-right">Items Sold</th>
                                                <th className="pb-3 text-right">Revenue</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {salesData.map((day, index) => (
                                                <tr key={index}>
                                                    <td className="py-3 text-sm text-gray-900">{day.date}</td>
                                                    <td className="py-3 text-sm text-gray-900 text-right">{day.orders}</td>
                                                    <td className="py-3 text-sm text-gray-900 text-right">{day.items_sold}</td>
                                                    <td className="py-3 text-sm font-medium text-gray-900 text-right">{formatPeso(day.revenue)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot className="border-t border-gray-200">
                                            <tr className="font-semibold">
                                                <td className="pt-3 text-sm text-gray-900">Total</td>
                                                <td className="pt-3 text-sm text-gray-900 text-right">{formatNumber(totalOrders)}</td>
                                                <td className="pt-3 text-sm text-gray-900 text-right">{formatNumber(totalItemsSold)}</td>
                                                <td className="pt-3 text-sm text-gray-900 text-right">{formatPeso(totalRevenue)}</td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                ) : (
                                    <div className="text-center py-12">
                                        <BarChart3 className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No sales data available</p>
                                        <p className="text-sm text-gray-400 mt-1">Try selecting a different date range</p>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        {/* ITEMS REPORT */}
                        {reportType === 'items' && (
                            <div className="space-y-4">
                                {topItems && topItems.length > 0 ? (
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-200">
                                                <th className="pb-3">#</th>
                                                <th className="pb-3">Item Name</th>
                                                <th className="pb-3 text-right">Quantity Sold</th>
                                                <th className="pb-3 text-right">Revenue</th>
                                                <th className="pb-3 text-right">Avg Price</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {topItems.map((item, index) => (
                                                <tr key={item.item_id || index}>
                                                    <td className="py-3 text-sm text-gray-500">{index + 1}</td>
                                                    <td className="py-3 text-sm font-medium text-gray-900">{item.item_name}</td>
                                                    <td className="py-3 text-sm text-gray-900 text-right">{formatNumber(item.quantity)}</td>
                                                    <td className="py-3 text-sm text-gray-900 text-right">{formatPeso(item.revenue)}</td>
                                                    <td className="py-3 text-sm text-gray-500 text-right">{formatPeso(item.price)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="text-center py-12">
                                        <Package className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No items data available</p>
                                        <p className="text-sm text-gray-400 mt-1">Try selecting a different date range</p>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        {/* PAYMENT METHODS REPORT */}
                        {reportType === 'payments' && (
                            <div className="space-y-4">
                                {paymentMethods && paymentMethods.length > 0 ? (
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-200">
                                                <th className="pb-3">Payment Method</th>
                                                <th className="pb-3 text-right">Orders</th>
                                                <th className="pb-3 text-right">Total Amount</th>
                                                <th className="pb-3 text-right">% of Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {paymentMethods.map((method, index) => {
                                                const percentage = totalRevenue > 0 ? ((method.total / totalRevenue) * 100).toFixed(1) : 0;
                                                return (
                                                    <tr key={index}>
                                                        <td className="py-3 text-sm font-medium text-gray-900">{method.method}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{formatNumber(method.order_count)}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{formatPeso(method.total)}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{percentage}%</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="text-center py-12">
                                        <CreditCard className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No payment data available</p>
                                        <p className="text-sm text-gray-400 mt-1">Try selecting a different date range</p>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        {/* ORDER TYPES REPORT */}
                        {reportType === 'orders' && (
                            <div className="space-y-4">
                                {orderTypes && orderTypes.length > 0 ? (
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-200">
                                                <th className="pb-3">Order Type</th>
                                                <th className="pb-3 text-right">Count</th>
                                                <th className="pb-3 text-right">Total Amount</th>
                                                <th className="pb-3 text-right">% of Orders</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {orderTypes.map((type, index) => {
                                                const typeLabels = {
                                                    'dine_in': '🍽️ Dine In',
                                                    'takeout': '🥡 Takeout',
                                                    'delivery': '🚚 Delivery'
                                                };
                                                const displayName = typeLabels[type.order_type] || type.order_type;
                                                const orderPercentage = totalOrders > 0 ? ((type.count / totalOrders) * 100).toFixed(1) : 0;
                                                return (
                                                    <tr key={index}>
                                                        <td className="py-3 text-sm font-medium text-gray-900">{displayName}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{formatNumber(type.count)}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{formatPeso(type.total)}</td>
                                                        <td className="py-3 text-sm text-gray-900 text-right">{orderPercentage}%</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="text-center py-12">
                                        <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No order type data available</p>
                                        <p className="text-sm text-gray-400 mt-1">Try selecting a different date range</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                
                <div className="space-y-5">
                    <div className="bg-white rounded-2xl border border-gray-100 p-5">
                        <h3 className="text-sm font-semibold text-gray-900 mb-4">Period Summary</h3>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <span className="text-sm text-gray-600">Date Range</span>
                                <span className="text-sm font-medium text-gray-900">{selectedRangeLabel}</span>
                            </div>
                            <div className="border-t border-gray-100 pt-4">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm text-gray-600">Total Revenue</span>
                                    <span className="text-lg font-bold text-blue-600">{formatPeso(totalRevenue)}</span>
                                </div>
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm text-gray-600">Total Orders</span>
                                    <span className="text-sm font-medium text-gray-900">{formatNumber(totalOrders)}</span>
                                </div>
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm text-gray-600">Items Sold</span>
                                    <span className="text-sm font-medium text-gray-900">{formatNumber(totalItemsSold)}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm text-gray-600">Avg Order Value</span>
                                    <span className="text-sm font-medium text-gray-900">{formatPeso(averageOrderValue)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="bg-white rounded-2xl border border-gray-100 p-5">
                        <h3 className="text-sm font-semibold text-gray-900 mb-4">Quick Actions</h3>
                        <div className="space-y-2">
                            <button onClick={() => handleExport('pdf')} className="w-full px-4 py-2.5 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors text-sm font-medium flex items-center justify-center gap-2">
                                <FileText className="w-4 h-4" /> Generate PDF Report
                            </button>
                            <button onClick={() => handleExport('excel')} className="w-full px-4 py-2.5 bg-emerald-50 text-emerald-700 rounded-lg hover:bg-emerald-100 transition-colors text-sm font-medium flex items-center justify-center gap-2">
                                <Download className="w-4 h-4" /> Export to Excel
                            </button>
                            <button onClick={() => window.print()} className="w-full px-4 py-2.5 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors text-sm font-medium flex items-center justify-center gap-2">
                                🖨️ Print Report
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </AdminLayout>
    );
}
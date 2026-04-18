import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Head, router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import {
    LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import {
    Calendar, Download, TrendingUp, TrendingDown, DollarSign,
    ShoppingBag, Package, ArrowUpRight, ArrowDownRight,
    BarChart2, LineChart as LineChartIcon, PieChart as PieChartIcon,
    Wallet, Percent, Database, RefreshCw,
    User, Home, Clock, AlertCircle,
    Coffee, Utensils, Beer, Wine, Pizza, Sandwich,
    Hash, Building2, Heart, FileText
} from 'lucide-react';
import axios from 'axios';

const formatPeso = (amount) => {
    if (amount === null || amount === undefined) return '₱0.00';
    return `₱${parseFloat(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
};

const formatNumber = (num) => {
    if (num === null || num === undefined) return '0';
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

const getItemIcon = (itemName) => {
    const name = itemName.toLowerCase();
    if (name.includes('coffee')) return <Coffee className="w-4 h-4" />;
    if (name.includes('pizza')) return <Pizza className="w-4 h-4" />;
    if (name.includes('sandwich') || name.includes('burger')) return <Sandwich className="w-4 h-4" />;
    if (name.includes('beer')) return <Beer className="w-4 h-4" />;
    if (name.includes('wine')) return <Wine className="w-4 h-4" />;
    return <Utensils className="w-4 h-4" />;
};

export default function Reports({
    metrics = {},
    revenueVsCogsData = [],
    profitMarginTrend = [],
    topItems = [],
    inventoryValuation = {},
    filters = {},
    recentTransactions = [],
    salesRecords = [],
    paymentMethods = [],
    orderTypes = [],
    stockAlerts = [],
    expensesData = [],
    topSellingItems = []
}) {
    const [transactionStats, setTransactionStats] = useState([]);
    const [groupBy, setGroupBy] = useState('day');
    const [loadingStats, setLoadingStats] = useState(false);
    const [showDateDropdown, setShowDateDropdown] = useState(false);
    const [showCustomDatePicker, setShowCustomDatePicker] = useState(false);
    const [customDateFrom, setCustomDateFrom] = useState('');
    const [customDateTo, setCustomDateTo] = useState('');
    const abortControllerRef = useRef(null);
    
    const dateRange = {
        start: filters?.start_date || new Date().toISOString().split('T')[0],
        end: filters?.end_date || new Date().toISOString().split('T')[0],
    };

    useEffect(() => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        fetchTransactionStats();
        
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [groupBy]);

    const fetchTransactionStats = async () => {
        setLoadingStats(true);
        abortControllerRef.current = new AbortController();
        
        try {
            const response = await axios.get('/admin/reports/transaction-stats', {
                params: {
                    start_date: dateRange.start,
                    end_date: dateRange.end,
                    group_by: groupBy,
                },
                signal: abortControllerRef.current.signal,
            });
            setTransactionStats(response.data.stats || []);
        } catch (error) {
            if (error.name !== 'AbortError' && error.response?.status !== 500) {
                console.error('Error fetching transaction stats:', error);
            }
            setTransactionStats([]);
        } finally {
            setLoadingStats(false);
        }
    };

    const dateRangeOptions = [
        { value: 'today', label: 'Today' },
        { value: 'yesterday', label: 'Yesterday' },
        { value: 'this_week', label: 'This Week' },
        { value: 'last_week', label: 'Last Week' },
        { value: 'this_month', label: 'This Month' },
        { value: 'last_month', label: 'Last Month' },
        { value: 'custom', label: 'Custom Range' },
    ];

    const handleDateRangeChange = (range) => {
        setShowDateDropdown(false);
        
        if (range === 'custom') {
            setShowCustomDatePicker(true);
            return;
        }

        let start = new Date();
        let end = new Date();

        switch (range) {
            case 'today': break;
            case 'yesterday':
                start = new Date(); start.setDate(start.getDate() - 1);
                end = new Date(start);
                break;
            case 'this_week':
                start = new Date(); start.setDate(start.getDate() - start.getDay() + 1);
                break;
            case 'last_week':
                start = new Date(); start.setDate(start.getDate() - start.getDay() - 6);
                end = new Date(); end.setDate(end.getDate() - end.getDay());
                break;
            case 'this_month':
                start = new Date(start.getFullYear(), start.getMonth(), 1);
                break;
            case 'last_month':
                start = new Date(start.getFullYear(), start.getMonth() - 1, 1);
                end = new Date(start.getFullYear(), start.getMonth(), 0);
                break;
        }

        router.get('/admin/reports', {
            start_date: start.toISOString().split('T')[0],
            end_date: end.toISOString().split('T')[0],
        }, { preserveState: true });
    };

    const applyCustomDateRange = () => {
        if (customDateFrom && customDateTo) {
            setShowCustomDatePicker(false);
            router.get('/admin/reports', {
                start_date: customDateFrom,
                end_date: customDateTo,
            }, { preserveState: true });
        }
    };

    const revenueCompositionData = useMemo(() => {
        const cogs = parseFloat(metrics?.total_cogs || 0);
        const profit = parseFloat(metrics?.gross_profit || 0);
        return [
            { name: 'COGS', value: cogs },
            { name: 'Profit', value: profit }
        ].filter(item => item.value > 0);
    }, [metrics]);

    const topItemsChartData = useMemo(() => {
        return (topItems || []).slice(0, 8).map(item => ({
            name: item.item_name?.length > 15 ? item.item_name.substring(0, 15) + '...' : item.item_name,
            fullName: item.item_name,
            profit: parseFloat(item.gross_profit || 0),
            revenue: parseFloat(item.total_revenue || 0),
            margin: parseFloat(item.profit_margin || 0)
        }));
    }, [topItems]);

    const topSellingItemsChartData = useMemo(() => {
        return (topSellingItems || []).slice(0, 5).map(item => ({
            name: item.name?.length > 20 ? item.name.substring(0, 20) + '...' : item.name,
            revenue: parseFloat(item.total_revenue) || 0,
            quantity: parseInt(item.total_quantity) || 0,
        }));
    }, [topSellingItems]);

    return (
        <>
            <Head title="Reports & Analytics" />
            <AdminLayout>
                <div className="p-6">
                    {/* Header */}
                    <div className="mb-8">
                        <div className="flex items-center justify-between">
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
                                <p className="text-sm text-gray-500 mt-1">Business performance insights and analytics</p>
                            </div>

                            <div className="flex items-center gap-3">
                                {/* Group By Toggle */}
                                <div className="flex items-center gap-2 bg-white rounded-lg border border-gray-300 p-1">
                                    <span className="text-sm text-gray-600 px-2">Group by:</span>
                                    {['day', 'week', 'month'].map((type) => (
                                        <button
                                            key={type}
                                            onClick={() => setGroupBy(type)}
                                            className={`px-3 py-1.5 text-sm rounded-md transition-all capitalize ${
                                                groupBy === type
                                                    ? 'bg-white text-gray-900 shadow-sm font-medium'
                                                    : 'text-gray-600 hover:text-gray-900'
                                            }`}
                                        >
                                            {type}
                                        </button>
                                    ))}
                                    <button
                                        onClick={fetchTransactionStats}
                                        disabled={loadingStats}
                                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                                    >
                                        <RefreshCw className={`w-4 h-4 ${loadingStats ? 'animate-spin' : ''}`} />
                                    </button>
                                </div>

                                {/* Export Button */}
                                <button
                                    onClick={() => window.print()}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
                                >
                                    <Download className="w-4 h-4" />
                                    Export PDF
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Stock Alerts */}
                    {stockAlerts && stockAlerts.length > 0 && (
                        <div className="mb-8">
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center gap-4">
                                <div className="p-3 bg-amber-100 rounded-lg">
                                    <AlertCircle className="w-5 h-5 text-amber-600" />
                                </div>
                                <div className="flex-1">
                                    <p className="font-medium text-amber-800">
                                        {stockAlerts.length} {stockAlerts.length === 1 ? 'item' : 'items'} low in stock
                                    </p>
                                    <p className="text-sm text-amber-600 mt-1">Restock soon to avoid running out</p>
                                </div>
                                <button 
                                    onClick={() => router.get('/admin/inventory')}
                                    className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm font-medium"
                                >
                                    View Inventory
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Metrics Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div className="p-2 bg-blue-50 rounded-lg">
                                    <DollarSign className="w-5 h-5 text-blue-600" />
                                </div>
                                <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-1 rounded-full">Revenue</span>
                            </div>
                            <p className="text-2xl font-bold text-gray-900">{formatPeso(metrics?.total_revenue || 0)}</p>
                            <p className="text-xs text-gray-500 mt-1">Total sales</p>
                        </div>

                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div className="p-2 bg-red-50 rounded-lg">
                                    <Package className="w-5 h-5 text-red-600" />
                                </div>
                                <span className="text-xs font-medium text-red-600 bg-red-50 px-2 py-1 rounded-full">COGS</span>
                            </div>
                            <p className="text-2xl font-bold text-gray-900">{formatPeso(metrics?.total_cogs || 0)}</p>
                            <p className="text-xs text-gray-500 mt-1">{((metrics?.total_cogs / metrics?.total_revenue * 100) || 0).toFixed(1)}% of revenue</p>
                        </div>

                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div className="p-2 bg-green-50 rounded-lg">
                                    <TrendingUp className="w-5 h-5 text-green-600" />
                                </div>
                                <span className="text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">Profit</span>
                            </div>
                            <p className="text-2xl font-bold text-gray-900">{formatPeso(metrics?.gross_profit || 0)}</p>
                            <p className="text-xs text-gray-500 mt-1">Gross profit</p>
                        </div>

                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div className="p-2 bg-purple-50 rounded-lg">
                                    <Percent className="w-5 h-5 text-purple-600" />
                                </div>
                                <span className="text-xs font-medium text-purple-600 bg-purple-50 px-2 py-1 rounded-full">Margin</span>
                            </div>
                            <p className="text-2xl font-bold text-gray-900">{(metrics?.profit_margin || 0).toFixed(2)}%</p>
                            <p className="text-xs text-gray-500 mt-1">Profit margin</p>
                        </div>
                    </div>

                    {/* Transaction Count Table - Moved to Top */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-base font-semibold text-gray-900">Transaction Count</h3>
                                <p className="text-gray-500 text-sm mt-0.5">
                                    {groupBy === 'day' ? 'Today\'s transactions' : groupBy === 'week' ? 'This week\'s transactions' : 'This month\'s transactions'}
                                </p>
                            </div>
                            <button
                                onClick={fetchTransactionStats}
                                disabled={loadingStats}
                                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
                            >
                                <RefreshCw className={`w-4 h-4 ${loadingStats ? 'animate-spin' : ''}`} />
                            </button>
                        </div>

                        {loadingStats ? (
                            <div className="flex items-center justify-center py-12">
                                <RefreshCw className="w-6 h-6 animate-spin text-gray-400" />
                                <span className="ml-2 text-gray-500">Loading...</span>
                            </div>
                        ) : transactionStats.length === 0 ? (
                            <div className="text-center py-12 text-gray-400">
                                <ShoppingBag className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                <p className="text-sm">No transactions found</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="min-w-full">
                                    <thead>
                                        <tr className="bg-gray-50 border-b border-gray-200">
                                            {groupBy === 'day' ? (
                                                // Day view - Individual transactions
                                                <>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Transaction ID</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date & Time</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Amount</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Payment</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                                                </>
                                            ) : (
                                                // Week/Month view - Daily summary
                                                <>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                                                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Day</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Transactions</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total Amount</th>
                                                    <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Avg per Transaction</th>
                                                </>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200">
                                        {transactionStats.map((stat, idx) => (
                                            <tr key={idx} className="hover:bg-gray-50">
                                                {groupBy === 'day' ? (
                                                    // Day view - Individual transactions
                                                    <>
                                                        <td className="px-4 py-3 text-sm">
                                                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                                                                {idx + 1}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm">
                                                            <span className="font-mono font-medium text-gray-900">{stat.txn_number || 'TXN-' + stat.id}</span>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm">
                                                            <div className="flex items-center gap-1">
                                                                {stat.is_hotel && <Building2 className="w-3 h-3 text-amber-600" />}
                                                                <span className="text-gray-900">{stat.customer_name || 'Walk-in Customer'}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm">
                                                            <div className="flex items-center gap-1">
                                                                <Clock className="w-3 h-3 text-gray-400" />
                                                                <span className="text-gray-600">
                                                                    {new Date(stat.created_at).toLocaleString('en-US', {
                                                                        dateStyle: 'medium',
                                                                        timeStyle: 'short'
                                                                    })}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <span className="font-bold text-gray-900">{formatPeso(stat.total_amount || 0)}</span>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm">
                                                            <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                                                                {stat.payment_method || 'Cash'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm">
                                                            <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                                                {stat.status || 'Completed'}
                                                            </span>
                                                        </td>
                                                    </>
                                                ) : (
                                                    // Week/Month view - Daily summary
                                                    <>
                                                        <td className="px-4 py-3 text-sm">
                                                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                                                                {idx + 1}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-sm font-medium text-gray-900">{stat.display}</td>
                                                        <td className="px-4 py-3 text-sm text-gray-500">{stat.day_of_week}</td>
                                                        <td className="px-4 py-3 text-right">
                                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                                                {stat.transaction_count}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <span className="font-bold text-gray-900">{formatPeso(stat.total_amount || 0)}</span>
                                                        </td>
                                                        <td className="px-4 py-3 text-right text-sm text-gray-600">
                                                            {formatPeso((stat.total_amount || 0) / (stat.transaction_count || 1))}
                                                        </td>
                                                    </>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    {/* Charts Row 1 */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        {/* Revenue vs COGS vs Profit */}
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">Revenue vs COGS vs Profit</h3>
                                    <p className="text-gray-500 text-sm mt-0.5">Performance breakdown over time</p>
                                </div>
                                <BarChart2 className="w-5 h-5 text-gray-400" />
                            </div>
                            <div className="h-64">
                                {revenueVsCogsData && revenueVsCogsData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart data={revenueVsCogsData}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                            <YAxis tick={{ fontSize: 12 }} tickFormatter={(value) => `₱${(value/1000).toFixed(0)}k`} />
                                            <Tooltip formatter={(value) => formatPeso(value)} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                            <Legend />
                                            <Bar dataKey="revenue" fill="#3B82F6" name="Revenue" radius={[4, 4, 0, 0]} />
                                            <Bar dataKey="cogs" fill="#EF4444" name="COGS" radius={[4, 4, 0, 0]} />
                                            <Bar dataKey="profit" fill="#10B981" name="Profit" radius={[4, 4, 0, 0]} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-gray-400">
                                        <div className="text-center">
                                            <BarChart2 className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                            <p className="text-sm">No data available</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Profit Margin Trend */}
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">Profit Margin Trend</h3>
                                    <p className="text-gray-500 text-sm mt-0.5">Margin percentage over time</p>
                                </div>
                                <LineChartIcon className="w-5 h-5 text-gray-400" />
                            </div>
                            <div className="h-64">
                                {profitMarginTrend && profitMarginTrend.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={profitMarginTrend}>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                                            <YAxis unit="%" tick={{ fontSize: 12 }} />
                                            <Tooltip formatter={(value) => `${value}%`} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                            <Legend />
                                            <Line type="monotone" dataKey="margin" stroke="#8B5CF6" strokeWidth={2} name="Profit Margin %" dot={{ fill: '#8B5CF6', r: 4 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-gray-400">
                                        <div className="text-center">
                                            <LineChartIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                            <p className="text-sm">No data available</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Charts Row 2 - Pie Charts */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                        {/* Payment Methods */}
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">Payment Methods</h3>
                                    <p className="text-gray-500 text-sm mt-0.5">Payment distribution</p>
                                </div>
                                <PieChartIcon className="w-5 h-5 text-gray-400" />
                            </div>
                            <div className="h-48">
                                {paymentMethods && paymentMethods.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie data={paymentMethods} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} outerRadius={60} fill="#8884d8" dataKey="value">
                                                {paymentMethods.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => formatPeso(value)} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-gray-400">
                                        <p className="text-sm">No data</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Order Types */}
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">Order Types</h3>
                                    <p className="text-gray-500 text-sm mt-0.5">Order channel distribution</p>
                                </div>
                                <ShoppingBag className="w-5 h-5 text-gray-400" />
                            </div>
                            <div className="h-48">
                                {orderTypes && orderTypes.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie data={orderTypes} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} outerRadius={60} fill="#8884d8" dataKey="value">
                                                {orderTypes.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => formatPeso(value)} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-gray-400">
                                        <p className="text-sm">No data</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Top Selling Items */}
                        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">Top Selling Items</h3>
                                    <p className="text-gray-500 text-sm mt-0.5">By quantity sold</p>
                                </div>
                                <TrendingUp className="w-5 h-5 text-gray-400" />
                            </div>
                            <div className="h-48">
                                {topSellingItemsChartData && topSellingItemsChartData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie data={topSellingItemsChartData} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} outerRadius={60} fill="#8884d8" dataKey="quantity">
                                                {topSellingItemsChartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                ))}
                                            </Pie>
                                            <Tooltip formatter={(value) => formatNumber(value)} />
                                        </PieChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-gray-400">
                                        <p className="text-sm">No data</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Top Selling Items Table */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                        <div className="p-6 border-b border-gray-200 bg-gray-50">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-amber-100 rounded-lg">
                                    <TrendingUp className="w-5 h-5 text-amber-600" />
                                </div>
                                <h3 className="text-lg font-semibold text-gray-900">Top Selling Items</h3>
                            </div>
                        </div>
                        
                        <div className="p-6">
                            {topSellingItems && topSellingItems.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-gray-200">
                                                <th className="px-4 py-3">Rank</th>
                                                <th className="px-4 py-3">Item</th>
                                                <th className="px-4 py-3">Category</th>
                                                <th className="px-4 py-3 text-right">Quantity</th>
                                                <th className="px-4 py-3 text-right">Revenue</th>
                                                <th className="px-4 py-3 text-right">Avg. Price</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-200">
                                            {topSellingItems.map((item, index) => (
                                                <tr key={item.id || index} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3">
                                                        <div className={`w-8 h-8 flex items-center justify-center rounded-full ${
                                                            index === 0 ? 'bg-yellow-100 text-yellow-800' :
                                                            index === 1 ? 'bg-gray-100 text-gray-800' :
                                                            index === 2 ? 'bg-amber-100 text-amber-800' :
                                                            'bg-blue-100 text-blue-800'
                                                        } font-bold text-sm`}>
                                                            #{index + 1}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <div className="p-2 bg-gray-100 rounded-lg">
                                                                {getItemIcon(item.name)}
                                                            </div>
                                                            <div>
                                                                <p className="font-medium text-gray-900">{item.name}</p>
                                                                <p className="text-xs text-gray-500">ID: #{item.id?.toString().padStart(4, '0')}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-sm text-gray-600">{item.category || 'N/A'}</td>
                                                    <td className="px-4 py-3 text-right">
                                                        <span className="font-medium text-gray-900">{formatNumber(item.total_quantity)}</span>
                                                        <span className="text-xs text-gray-500 ml-1">units</span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <span className="font-bold text-green-600">{formatPeso(item.total_revenue)}</span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <span className="text-gray-700">{formatPeso(item.avg_price)}</span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="text-center py-12 text-gray-400">
                                    <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">No sales data available</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </AdminLayout>
        </>
    );
}
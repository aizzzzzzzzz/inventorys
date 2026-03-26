import React, { useState, useMemo } from 'react';
import { Head, router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import {
    LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts';
import {
    Calendar, Download, TrendingUp, TrendingDown, DollarSign,
    ShoppingBag, Package, ArrowUpRight, ArrowDownRight,
    BarChart2, LineChart as LineChartIcon, PieChart as PieChartIcon,
    Wallet, Percent, Database, Filter
} from 'lucide-react';

const formatPeso = (amount) => {
    if (amount === null || amount === undefined) return '₱0.00';
    return `₱${parseFloat(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
};

const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// Metric Card Component
const MetricCard = ({ title, value, subvalue, icon: Icon, trend, trendValue, color = 'blue' }) => {
    const colorClasses = {
        blue: 'bg-blue-50 text-blue-600',
        green: 'bg-green-50 text-green-600',
        purple: 'bg-purple-50 text-purple-600',
        orange: 'bg-orange-50 text-orange-600',
        red: 'bg-red-50 text-red-600',
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-sm font-medium text-gray-600">{title}</p>
                    <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
                    {subvalue && <p className="text-sm text-gray-500 mt-1">{subvalue}</p>}
                </div>
                <div className={`p-3 rounded-lg ${colorClasses[color]}`}>
                    <Icon className="w-6 h-6" />
                </div>
            </div>
            {trend && (
                <div className={`flex items-center mt-4 text-sm ${trend === 'up' ? 'text-green-600' : 'text-red-600'}`}>
                    {trend === 'up' ? <TrendingUp className="w-4 h-4 mr-1" /> : <TrendingDown className="w-4 h-4 mr-1" />}
                    <span className="font-medium">{trendValue}%</span>
                    <span className="text-gray-500 ml-1">vs last period</span>
                </div>
            )}
        </div>
    );
};

export default function Reports({
    metrics = {},
    revenueVsCogsData = [],
    profitMarginTrend = [],
    topItems = [],
    inventoryValuation = {},
    filters = {}
}) {
    const [dateRange, setDateRange] = useState({
        start: filters?.start_date || new Date().toISOString().split('T')[0],
        end: filters?.end_date || new Date().toISOString().split('T')[0],
    });

    const handleExport = () => {
        window.location.href = `/admin/reports/export-cogs?start_date=${dateRange.start}&end_date=${dateRange.end}`;
    };

    const handleDateFilter = () => {
        router.get('/admin/reports', {
            start_date: dateRange.start,
            end_date: dateRange.end,
        });
    };

    // Revenue vs COGS Chart
    const revenueVsCogsChart = useMemo(() => {
        if (!revenueVsCogsData || revenueVsCogsData.length === 0) {
            return (
                <div className="h-[300px] flex items-center justify-center text-gray-400">
                    No data available for the selected period
                </div>
            );
        }
        return (
            <ResponsiveContainer width="100%" height={300}>
                <BarChart data={revenueVsCogsData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip formatter={(value) => formatPeso(value)} />
                    <Legend />
                    <Bar dataKey="revenue" fill="#3B82F6" name="Revenue" />
                    <Bar dataKey="cogs" fill="#EF4444" name="COGS" />
                    <Bar dataKey="profit" fill="#10B981" name="Profit" />
                </BarChart>
            </ResponsiveContainer>
        );
    }, [revenueVsCogsData]);

    // Profit Margin Trend Chart
    const profitMarginChart = useMemo(() => {
        if (!profitMarginTrend || profitMarginTrend.length === 0) {
            return (
                <div className="h-[300px] flex items-center justify-center text-gray-400">
                    No data available for the selected period
                </div>
            );
        }
        return (
            <ResponsiveContainer width="100%" height={300}>
                <LineChart data={profitMarginTrend}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis unit="%" />
                    <Tooltip formatter={(value) => `${value}%`} />
                    <Legend />
                    <Line type="monotone" dataKey="margin" stroke="#8B5CF6" strokeWidth={2} name="Profit Margin %" />
                </LineChart>
            </ResponsiveContainer>
        );
    }, [profitMarginTrend]);

    // Top Items Chart
    const topItemsChart = useMemo(() => {
        if (!topItems || topItems.length === 0) {
            return (
                <div className="h-[300px] flex items-center justify-center text-gray-400">
                    No data available
                </div>
            );
        }
        return (
            <ResponsiveContainer width="100%" height={300}>
                <BarChart data={(topItems || []).slice(0, 10)}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="item_name" tick={{ fontSize: 10 }} />
                    <YAxis />
                    <Tooltip formatter={(value) => formatPeso(value)} />
                    <Legend />
                    <Bar dataKey="gross_profit" fill="#10B981" name="Gross Profit" />
                    <Bar dataKey="total_revenue" fill="#3B82F6" name="Revenue" />
                </BarChart>
            </ResponsiveContainer>
        );
    }, [topItems]);

    return (
        <>
            <Head title="Reports - COGS & Profit Analytics" />
            <AdminLayout>
                <div className="p-6">
                    {/* Header */}
                    <div className="flex justify-between items-center mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Reports & Analytics</h1>
                        <p className="text-gray-500 mt-1">COGS, Profit Margins, and Inventory Valuation</p>
                    </div>
                    <div className="flex gap-3">
                        {/* Date Filter */}
                        <div className="flex items-center gap-2 bg-white rounded-lg border border-gray-300 p-2">
                            <Filter className="w-4 h-4 text-gray-500" />
                            <input
                                type="date"
                                value={dateRange.start}
                                onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                                className="text-sm border-none focus:ring-0"
                            />
                            <span className="text-gray-400">to</span>
                            <input
                                type="date"
                                value={dateRange.end}
                                onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                                className="text-sm border-none focus:ring-0"
                            />
                            <button
                                onClick={handleDateFilter}
                                className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
                            >
                                Apply
                            </button>
                        </div>

                        {/* Export Button */}
                        <button
                            onClick={handleExport}
                            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                        >
                            <Download className="w-4 h-4" />
                            Export COGS Report
                        </button>
                    </div>
                </div>

                {/* Key Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
                    <MetricCard
                        title="Total Revenue"
                        value={formatPeso(metrics?.total_revenue || 0)}
                        icon={DollarSign}
                        color="blue"
                    />
                    <MetricCard
                        title="Total COGS"
                        value={formatPeso(metrics?.total_cogs || 0)}
                        subvalue={`${((metrics?.total_cogs / metrics?.total_revenue * 100) || 0).toFixed(1)}% of revenue`}
                        icon={Package}
                        color="red"
                    />
                    <MetricCard
                        title="Gross Profit"
                        value={formatPeso(metrics?.gross_profit || 0)}
                        icon={TrendingUp}
                        color="green"
                    />
                    <MetricCard
                        title="Profit Margin"
                        value={`${(metrics?.profit_margin || 0).toFixed(2)}%`}
                        icon={Percent}
                        color="purple"
                    />
                </div>

                {/* Additional Metrics */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                    <MetricCard
                        title="Total Orders"
                        value={metrics?.total_orders || 0}
                        icon={ShoppingBag}
                        color="orange"
                    />
                    <MetricCard
                        title="Average Order Value"
                        value={formatPeso(metrics?.average_order_value || 0)}
                        icon={BarChart2}
                        color="blue"
                    />
                </div>

                {/* Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                    {/* Revenue vs COGS */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4">Revenue vs COGS vs Profit</h3>
                        {revenueVsCogsChart}
                    </div>

                    {/* Profit Margin Trend */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4">Profit Margin Trend</h3>
                        {profitMarginChart}
                    </div>
                </div>

                {/* Top Performing Items */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Top 10 Performing Items (by Profit)</h3>
                    {topItemsChart}

                    {/* Top Items Table */}
                    <div className="mt-6 overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Units Sold</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Revenue</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">COGS</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Gross Profit</th>
                                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Margin %</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {(topItems || []).map((item, idx) => (
                                    <tr key={idx} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 text-sm font-medium text-gray-900">{item.item_name}</td>
                                        <td className="px-6 py-4 text-sm text-right text-gray-500">{item.units_sold}</td>
                                        <td className="px-6 py-4 text-sm text-right text-gray-900">{formatPeso(item.total_revenue)}</td>
                                        <td className="px-6 py-4 text-sm text-right text-red-600">{formatPeso(item.total_cost)}</td>
                                        <td className="px-6 py-4 text-sm text-right text-green-600">{formatPeso(item.gross_profit)}</td>
                                        <td className="px-6 py-4 text-sm text-right">
                                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                                item.profit_margin >= 50 ? 'bg-green-100 text-green-800' :
                                                item.profit_margin >= 30 ? 'bg-yellow-100 text-yellow-800' :
                                                'bg-red-100 text-red-800'
                                            }`}>
                                                {item.profit_margin.toFixed(1)}%
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Inventory Valuation Summary */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-semibold text-gray-900">Inventory Valuation Summary</h3>
                        <button
                            onClick={() => router.get('/admin/reports/inventory-valuation')}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                        >
                            <Database className="w-4 h-4" />
                            View Full Report
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-blue-50 rounded-lg p-4">
                            <p className="text-sm text-blue-600 font-medium">Total Inventory Value</p>
                            <p className="text-2xl font-bold text-blue-900 mt-1">
                                {formatPeso(inventoryValuation?.summary?.total_valuation || 0)}
                            </p>
                        </div>
                        <div className="bg-green-50 rounded-lg p-4">
                            <p className="text-sm text-green-600 font-medium">Total SKUs</p>
                            <p className="text-2xl font-bold text-green-900 mt-1">
                                {inventoryValuation?.summary?.total_skus || 0}
                            </p>
                        </div>
                        <div className="bg-purple-50 rounded-lg p-4">
                            <p className="text-sm text-purple-600 font-medium">Total Units</p>
                            <p className="text-2xl font-bold text-purple-900 mt-1">
                                {inventoryValuation?.summary?.total_items || 0}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </AdminLayout>
        </>
    );
}

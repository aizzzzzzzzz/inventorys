// resources/js/Pages/Admin/Inventory/Index.jsx

import React, { useState, useEffect } from 'react';
import { 
    Package, 
    ChefHat, 
    ShoppingCart, 
    AlertTriangle, 
    BarChart3,
    Truck,
    Settings,
    X,
    Loader2,
    Save,
    Plus,
    Search,
    Edit,
    Trash2,
    CheckCircle,
    RefreshCw,
    FileText,
    DollarSign,
    TrendingDown,
    TrendingUp,
    ClipboardList,
    History
} from 'lucide-react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Head } from '@inertiajs/react';
import Ingredients from './Ingredients';
import RecipeManager from '../../../Components/RecipeManager';
import LowStockWidget from './Widgets/LowStockWidget';

export default function InventoryIndex({ auth, ingredients: initialIngredients, items, stats }) {
    const [activeTab, setActiveTab] = useState('ingredients');
    const [ingredients, setIngredients] = useState(initialIngredients || []);
    const [localStats, setLocalStats] = useState(stats || {
        total_ingredients: 0,
        total_items_with_recipe: 0,
        items_needing_recipe: 0,
        low_stock_ingredients: 0
    });
    const [showRecipeManager, setShowRecipeManager] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [availableIngredients, setAvailableIngredients] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [notification, setNotification] = useState(null);

    // Fetch ingredients and fresh stats from API
    const fetchIngredients = async () => {
        try {
            const [ingResponse, statsResponse] = await Promise.all([
                fetch('/admin/inventory/ingredients'),
                fetch('/admin/inventory/stats'),
            ]);
            const ingData = await ingResponse.json();
            if (ingData.success) {
                setIngredients(ingData.ingredients);
                setAvailableIngredients(ingData.ingredients);
                // Derive low-stock count from fresh ingredient data
                const lowStock = ingData.ingredients.filter(
                    ing => ing.quantity <= ing.min_stock
                ).length;
                setLocalStats(prev => ({
                    ...prev,
                    total_ingredients: ingData.ingredients.length,
                    low_stock_ingredients: lowStock,
                }));
            }
            // If the /stats endpoint exists, use it for recipe counts which
            // cannot be derived from the ingredients list alone.
            if (statsResponse.ok) {
                const statsData = await statsResponse.json();
                if (statsData.success && statsData.stats) {
                    setLocalStats(prev => ({ ...prev, ...statsData.stats }));
                }
            }
        } catch (error) {
            console.error('Failed to fetch ingredients:', error);
        }
    };

    // Initial data load
    useEffect(() => {
        fetchIngredients();
    }, []);

    // Update available ingredients when ingredients change
    useEffect(() => {
        setAvailableIngredients(ingredients);
    }, [ingredients]);

    // Show notification
    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    // Get CSRF token
    const getCsrfToken = () => {
        return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    };

    // Handle save recipe
    const handleSaveRecipe = async (recipeData) => {
        if (!selectedItem) return;

        setIsLoading(true);
        try {
            const response = await fetch(`/admin/inventory/items/${selectedItem.id}/recipe`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'Accept': 'application/json'
                },
                body: JSON.stringify(recipeData)
            });

            const data = await response.json();

            if (data.success) {
                showNotification('Recipe saved successfully!');
                setShowRecipeManager(false);
                setSelectedItem(null);
            } else {
                showNotification(data.message || 'Failed to save recipe', 'error');
            }
        } catch (error) {
            showNotification('Error saving recipe', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Open recipe manager for an item
    const openRecipeManager = (item) => {
        setSelectedItem(item);
        setShowRecipeManager(true);
    };

    // Stats cards data
    const statsCards = [
        {
            label: 'Total Ingredients',
            value: localStats.total_ingredients,
            icon: Package,
            color: 'blue',
            bg: 'bg-blue-100',
            text: 'text-blue-600'
        },
        {
            label: 'Items with Recipes',
            value: localStats.total_items_with_recipe,
            icon: ChefHat,
            color: 'emerald',
            bg: 'bg-emerald-100',
            text: 'text-emerald-600'
        },
        {
            label: 'Items Needing Recipe',
            value: localStats.items_needing_recipe,
            icon: ClipboardList,
            color: 'amber',
            bg: 'bg-amber-100',
            text: 'text-amber-600'
        },
        {
            label: 'Low Stock Items',
            value: localStats.low_stock_ingredients,
            icon: TrendingDown,
            color: 'red',
            bg: 'bg-red-100',
            text: 'text-red-600'
        }
    ];

    const tabs = [
        { id: 'ingredients', label: 'Ingredients', icon: Package },
    ];

    // Filter items based on search term

    return (
        <AdminLayout auth={auth}>
            <Head title="Inventory Management" />
        <div className="space-y-6">
            {/* Notifications */}
            {notification && (
                <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 animate-slide-in ${
                    notification.type === 'success' ? 'bg-green-500' : 'bg-red-500'
                } text-white`}>
                    {notification.type === 'success' ? 
                        <CheckCircle className="w-5 h-5" /> : 
                        <AlertTriangle className="w-5 h-5" />
                    }
                    <span>{notification.message}</span>
                    <button onClick={() => setNotification(null)} className="ml-4">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                        <Package className="h-8 w-8 text-emerald-600" />
                        Inventory Management
                    </h1>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => {
                            fetchIngredients();
                        }}
                        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-2"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {statsCards.map((stat, index) => (
                    <div key={index} className="bg-white rounded-xl p-6 border border-gray-200">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-gray-500">{stat.label}</p>
                                <p className="text-3xl font-bold text-gray-900 mt-1">{stat.value}</p>
                            </div>
                            <div className={`p-3 rounded-lg ${stat.bg}`}>
                                <stat.icon className={`h-6 w-6 ${stat.text}`} />
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="flex border-b border-gray-200 overflow-x-auto">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center gap-2 px-6 py-4 text-sm font-medium whitespace-nowrap transition-colors ${
                                activeTab === tab.id
                                    ? 'text-emerald-600 border-b-2 border-emerald-600 bg-emerald-50'
                                    : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'
                            }`}
                        >
                            <tab.icon className="h-4 w-4" />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Tab Content */}
                <div className="p-6">
                    {activeTab === 'ingredients' && (
                        <Ingredients 
                            ingredients={ingredients} 
                            onUpdate={() => fetchIngredients()}
                        />
                    )}

                    {activeTab === 'purchase-orders' && (
                        <div className="text-center py-12">
                            <ShoppingCart className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">Purchase Orders</h3>
                            <p className="text-gray-500 mb-4">Manage your purchase orders and supplier deliveries</p>
                            <a
                                href="/admin/inventory/purchase-orders"
                                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                            >
                                View Purchase Orders
                            </a>
                        </div>
                    )}

                    {activeTab === 'suppliers' && (
                        <div className="text-center py-12">
                            <Truck className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">Suppliers</h3>
                            <p className="text-gray-500 mb-4">Manage your suppliers and contacts</p>
                            <a
                                href="/admin/inventory/suppliers"
                                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                            >
                                View Suppliers
                            </a>
                        </div>
                    )}

                    {activeTab === 'reports' && (
                        <div className="space-y-4">
                            <h2 className="text-lg font-semibold text-gray-900">Inventory Reports</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                <a
                                    href="/admin/inventory/reports/usage"
                                    className="bg-white rounded-xl p-6 border border-gray-200 hover:border-emerald-300 transition-colors"
                                >
                                    <BarChart3 className="h-8 w-8 text-blue-600 mb-3" />
                                    <h3 className="font-medium text-gray-900">Usage Report</h3>
                                    <p className="text-sm text-gray-500 mt-1">Track ingredient usage over time</p>
                                </a>
                                <a
                                    href="/admin/inventory/reports/waste"
                                    className="bg-white rounded-xl p-6 border border-gray-200 hover:border-emerald-300 transition-colors"
                                >
                                    <TrendingDown className="h-8 w-8 text-red-600 mb-3" />
                                    <h3 className="font-medium text-gray-900">Waste Report</h3>
                                    <p className="text-sm text-gray-500 mt-1">Monitor wasted ingredients</p>
                                </a>
                                <a
                                    href="/admin/inventory/reports/valuation"
                                    className="bg-white rounded-xl p-6 border border-gray-200 hover:border-emerald-300 transition-colors"
                                >
                                    <DollarSign className="h-8 w-8 text-emerald-600 mb-3" />
                                    <h3 className="font-medium text-gray-900">Stock Valuation</h3>
                                    <p className="text-sm text-gray-500 mt-1">Current inventory value</p>
                                </a>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Recipe Manager Modal */}
            {showRecipeManager && selectedItem && (
                <RecipeManager
                    item={selectedItem}
                    ingredients={availableIngredients}
                    onSave={handleSaveRecipe}
                    onClose={() => {
                        setShowRecipeManager(false);
                        setSelectedItem(null);
                    }}
                />
            )}
        </div>
        </AdminLayout>
    );
}
// resources/js/Pages/Admin/Inventory/Ingredients.jsx
import React, { useState, useEffect } from 'react';
import {
    Package,
    Plus,
    Edit,
    Trash2,
    Search,
    AlertTriangle,
    CheckCircle,
    XCircle,
    DollarSign,
    Scale,
    TrendingDown,
    Loader2,
    X,
    Save,
    Filter,
    RefreshCw,
    Download,
    Upload,
    Calculator
} from 'lucide-react';
import { todayPH } from '@/utils/phTime';

export default function Ingredients({ ingredients: initialIngredients = [], onUpdate }) {
    const [ingredients, setIngredients] = useState(initialIngredients);
    const [searchTerm, setSearchTerm] = useState('');
    const [showAddModal, setShowAddModal] = useState(false);
    const [showUsageExport, setShowUsageExport] = useState(false);
    const [exportPeriod, setExportPeriod] = useState('today');

    // Close usage export dropdown on outside click
    useEffect(() => {
        if (!showUsageExport) return;
        const handler = (e) => {
            if (!e.target.closest('[data-export-dropdown]')) setShowUsageExport(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [showUsageExport]);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [showBulkModal, setShowBulkModal] = useState(false);
    const [selectedIngredient, setSelectedIngredient] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [notification, setNotification] = useState(null);
    
    // Form states
    const [showCostCalc, setShowCostCalc] = useState(false);
    const [costCalc, setCostCalc] = useState({ packSize: '', packUnit: 'g', qtyPacks: '', minPacks: '' });

    const computePurchase = (calc, stockUnit) => {
        const packSize = parseFloat(calc.packSize);
        const convert = (val, from, to) => {
            if (!val || from === to) return val;
            if (from === 'g'  && to === 'kg') return val / 1000;
            if (from === 'kg' && to === 'g')  return val * 1000;
            if (from === 'ml' && to === 'l')  return val / 1000;
            if (from === 'l'  && to === 'ml') return val * 1000;
            return val;
        };
        const packInStockUnit = convert(packSize, calc.packUnit, stockUnit);
        if (!packSize || !packInStockUnit) return null;

        const qtyBought = parseFloat(calc.qtyPacks);
        let stockQty = null;
        if (qtyBought && packInStockUnit) {
            stockQty = qtyBought * packInStockUnit;
        }

        const minPacksVal = parseFloat(calc.minPacks);
        let minStock = null;
        if (minPacksVal && packInStockUnit) {
            minStock = minPacksVal * packInStockUnit;
        }
        return { stockQty, minStock, packInStockUnit };
    };

    const [formData, setFormData] = useState({
        name: '',
        unit: 'kg',
        is_dry: true,
        pieces_per_box: null,
        quantity: 0,
        min_stock: 1,
        cost_per_unit: 0
    });

    // Unit options based on dry/wet
    const dryUnits = [
        { value: 'kg', label: 'kg (kilogram)' },
        { value: 'g', label: 'g (gram)' }
    ];

    const wetUnits = [
        { value: 'L', label: 'L (liter)' },
        { value: 'mL', label: 'mL (milliliter)' }
    ];

    const otherUnits = [
        { value: 'piece', label: 'piece' },
        { value: 'pack', label: 'pack' },
        { value: 'box', label: 'box' }
    ];

    const getUnitOptions = () => {
        if (formData.is_dry) {
            return [...dryUnits, ...otherUnits];
        } else {
            return [...wetUnits, ...otherUnits];
        }
    };


    // Bulk update state
    const [bulkUpdates, setBulkUpdates] = useState([]);

    // Filter ingredients
    const filteredIngredients = ingredients.filter(ing =>
        ing.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        ing.unit.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // Low stock ingredients
    const lowStockIngredients = ingredients.filter(ing => 
        ing.quantity <= ing.min_stock && ing.quantity > 0
    );
    
    const outOfStockIngredients = ingredients.filter(ing => ing.quantity <= 0);

    const formatStock = (ingredient) => {
        if (ingredient.pieces_per_box && (ingredient.unit === 'piece' || ingredient.unit === 'pcs')) {
            const boxes = Math.floor(ingredient.quantity / ingredient.pieces_per_box);
            const loose = ingredient.quantity % ingredient.pieces_per_box;

            if (loose > 0) {
                return `${ingredient.quantity} pcs (${boxes} box, ${loose} loose)`;
            }

            return `${ingredient.quantity} pcs (${boxes} boxes)`;
        }

        return `${ingredient.quantity} ${ingredient.unit}`;
    };

    // Show notification
    const showNotification = (message, type = 'success') => {
        setNotification({ message, type });
        setTimeout(() => setNotification(null), 3000);
    };

    // Get CSRF token
    const getCsrfToken = () => {
        return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
    };

    // Handle add ingredient
    const handleAddIngredient = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await fetch('/admin/inventory/ingredients', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'Accept': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const data = await response.json();

            if (data.success) {
                setIngredients([...ingredients, data.ingredient]);
                setShowAddModal(false);
                setFormData({ name: '', unit: 'kg', is_dry: true, pieces_per_box: null, quantity: 0, min_stock: 1, cost_per_unit: 0 });
                showNotification('Ingredient added successfully');
            } else {
                showNotification(data.message || 'Failed to add ingredient', 'error');
            }
        } catch (error) {
            showNotification('Error adding ingredient', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Handle update ingredient
    const handleUpdateIngredient = async (e) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await fetch(`/admin/inventory/ingredients/${selectedIngredient.id}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'Accept': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const data = await response.json();

            if (data.success) {
                setIngredients(ingredients.map(ing => 
                    ing.id === selectedIngredient.id ? data.ingredient : ing
                ));
                setShowEditModal(false);
                showNotification('Ingredient updated successfully');
            } else {
                showNotification(data.message || 'Failed to update ingredient', 'error');
            }
        } catch (error) {
            showNotification('Error updating ingredient', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Handle delete ingredient with validation
    const handleDeleteIngredient = async () => {
        // Validate selected ingredient before attempting deletion
        if (!selectedIngredient || !selectedIngredient.id || selectedIngredient.id === undefined || selectedIngredient.id === null) {
            showNotification('Cannot delete: Invalid ingredient ID', 'error');
            setShowDeleteModal(false);
            return;
        }

        setIsLoading(true);

        try {
            const response = await fetch(`/admin/inventory/ingredients/${selectedIngredient.id}`, {
                method: 'DELETE',
                headers: {
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'Accept': 'application/json'
                }
            });

            const data = await response.json();

            if (data.success) {
                setIngredients(ingredients.filter(ing => ing.id !== selectedIngredient.id));
                setShowDeleteModal(false);
                showNotification('Ingredient deleted successfully');
            } else {
                showNotification(data.message || 'Failed to delete ingredient', 'error');
            }
        } catch (error) {
            showNotification('Error deleting ingredient', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Handle bulk stock update
    const handleBulkUpdate = async () => {
        setIsLoading(true);

        try {
            const response = await fetch('/admin/inventory/bulk-update-stock', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                    'Accept': 'application/json'
                },
                body: JSON.stringify({ updates: bulkUpdates })
            });

            const data = await response.json();

            if (data.success) {
                setIngredients(data.ingredients);
                setShowBulkModal(false);
                setBulkUpdates([]);
                showNotification('Stock updated successfully');
            } else {
                showNotification(data.message || 'Failed to update stock', 'error');
            }
        } catch (error) {
            showNotification('Error updating stock', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Export ingredients
    const exportIngredients = () => {
        const csv = [
            ['Name', 'Unit', 'Current Stock', 'Min Stock'],
            ...ingredients.map(ing => [
                ing.name,
                ing.unit,
                Number(ing.quantity).toFixed(3),
                Number(ing.min_stock).toFixed(3),
            ])
        ].map(row => row.join(',')).join('\n');

        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ingredients-${todayPH()}.csv`;
        a.click();
    };

    // Export usage report (Starting Stock / Used / Remaining) from backend
    // Export usage report (Starting Stock / Used / Remaining) from backend
    const exportUsageReport = (period) => {
        window.location.href = `/admin/inventory/reports/export-usage?period=${period}`;
        setShowUsageExport(false);
    };

    return (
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
                    <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                        <Package className="h-6 w-6 text-emerald-600" />
                        Ingredient Inventory
                    </h2>
                </div>
                <div className="flex gap-2 items-center">
                    {/* Usage Report Export — Starting Stock / Used / Remaining */}
                    <div className="relative" data-export-dropdown>
                        <button
                            onClick={() => setShowUsageExport(!showUsageExport)}
                            className="px-4 py-2 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200 flex items-center gap-2"
                        >
                            <Download className="h-4 w-4" />
                            Usage Report
                        </button>
                        {showUsageExport && (
                            <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-50 w-48 overflow-hidden">
                                <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100">
                                    Export Period
                                </div>
                                {[
                                    { value: 'today', label: 'Today' },
                                    { value: 'week',  label: 'This Week' },
                                    { value: 'month', label: 'This Month' },
                                ].map(opt => (
                                    <button
                                        key={opt.value}
                                        onClick={() => exportUsageReport(opt.value)}
                                        className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 flex items-center gap-2"
                                    >
                                        <Download className="h-3.5 w-3.5" />
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Raw ingredients list export */}
                    <button
                        onClick={exportIngredients}
                        className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-2"
                    >
                        <Download className="h-4 w-4" />
                        Export List
                    </button>
                    <button
                        onClick={() => setShowBulkModal(true)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
                    >
                        <Upload className="h-4 w-4" />
                        Bulk Update
                    </button>
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 flex items-center gap-2"
                    >
                        <Plus className="h-4 w-4" />
                        Add Ingredient
                    </button>
                </div>
            </div>

            {/* Alert Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl p-6 border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Total Ingredients</p>
                            <p className="text-2xl font-bold text-gray-900">{ingredients.length}</p>
                        </div>
                        <div className="p-3 bg-blue-100 rounded-lg">
                            <Package className="h-6 w-6 text-blue-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl p-6 border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Low Stock Items</p>
                            <p className="text-2xl font-bold text-amber-600">{lowStockIngredients.length}</p>
                        </div>
                        <div className="p-3 bg-amber-100 rounded-lg">
                            <TrendingDown className="h-6 w-6 text-amber-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl p-6 border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Out of Stock</p>
                            <p className="text-2xl font-bold text-red-600">{outOfStockIngredients.length}</p>
                        </div>
                        <div className="p-3 bg-red-100 rounded-lg">
                            <XCircle className="h-6 w-6 text-red-600" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Search */}
            <div className="bg-white rounded-xl p-4 border border-gray-200">
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search ingredients by name or unit..."
                            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                        />
                    </div>
                    {searchTerm && (
                        <button
                            onClick={() => setSearchTerm('')}
                            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 flex items-center gap-2"
                        >
                            <X className="h-4 w-4" />
                            Clear
                        </button>
                    )}
                </div>
                {searchTerm && (
                    <p className="text-sm text-gray-500 mt-2">
                        Showing {filteredIngredients.length} of {ingredients.length} ingredients
                    </p>
                )}
            </div>

            {/* Ingredients Table */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Ingredient
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Unit
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Current Stock
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Min Stock
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Status
                            </th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {filteredIngredients.map((ingredient) => {
                            const isLowStock = ingredient.quantity <= ingredient.min_stock && ingredient.quantity > 0;
                            const isOutOfStock = ingredient.quantity <= 0;
                            
                            return (
                                <tr key={ingredient.id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4">
                                        <div className="font-medium text-gray-900">{ingredient.name}</div>
                                    </td>
                                    <td className="px-6 py-4 text-gray-600">{ingredient.unit}</td>
                                    <td className="px-6 py-4">
                                        <span className={`font-medium ${
                                            isOutOfStock ? 'text-red-600' :
                                            isLowStock ? 'text-amber-600' : 'text-gray-900'
                                        }`}>
                                            {formatStock(ingredient)}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-gray-600">{ingredient.min_stock}</td>
                                    <td className="px-6 py-4">
                                        {isOutOfStock ? (
                                            <span className="px-2 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                                                Out of Stock
                                            </span>
                                        ) : isLowStock ? (
                                            <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-medium">
                                                Low Stock
                                            </span>
                                        ) : (
                                            <span className="px-2 py-1 bg-green-100 text-green-700 rounded-full text-xs font-medium">
                                                In Stock
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button
                                            onClick={() => {
                                                setSelectedIngredient(ingredient);
                                                setFormData({
                                                    name: ingredient.name,
                                                    unit: ingredient.unit,
                                                    is_dry: ingredient.is_dry ?? true,
                                                    pieces_per_box: ingredient.pieces_per_box ?? null,
                                                    quantity: ingredient.quantity ?? 0,
                                                    min_stock: ingredient.min_stock ?? 1,
                                                    cost_per_unit: ingredient.cost_per_unit ?? 0,
                                                });
                                                setCostCalc({ packSize: '', packUnit: 'g', qtyPacks: '', minPacks: '' });
                                                setShowCostCalc(false);
                                                setShowEditModal(true);
                                            }}
                                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg mr-2"
                                        >
                                            <Edit className="h-4 w-4" />
                                        </button>
                                        <button
                                            onClick={() => {
                                                if (!ingredient.id) {
                                                    showNotification('Cannot delete: Invalid ingredient ID', 'error');
                                                    return;
                                                }
                                                setSelectedIngredient(ingredient);
                                                setShowDeleteModal(true);
                                            }}
                                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {filteredIngredients.length === 0 && (
                    <div className="text-center py-12">
                        <Package className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                        <p className="text-gray-500">No ingredients found</p>
                    </div>
                )}
            </div>

            {/* Add/Edit Modal */}
            {(showAddModal || showEditModal) && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                        {/* Header */}
                        <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-200 flex items-center justify-between rounded-t-2xl z-10">
                            <h3 className="text-xl font-bold text-gray-900">
                                {showAddModal ? 'Add New Ingredient' : 'Edit Ingredient'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowAddModal(false);
                                    setShowEditModal(false);
                                    setFormData({ name: '', unit: 'kg', is_dry: true, pieces_per_box: null, quantity: 0, min_stock: 1, cost_per_unit: 0 });
                                    setCostCalc({ packSize: '', packUnit: 'g', qtyPacks: '', minPacks: '' });
                                    setShowCostCalc(false);
                                }}
                                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                <X className="h-5 w-5 text-gray-500" />
                            </button>
                        </div>
 
                        <form onSubmit={showAddModal ? handleAddIngredient : handleUpdateIngredient}>
                            <div className="p-6 space-y-5">
                                {/* Name */}
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                                        Name <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-all"
                                        placeholder="e.g. All-purpose flour"
                                        required
                                    />
                                </div>
 
                                {/* Ingredient Type */}
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                                        Ingredient Type <span className="text-red-500">*</span>
                                    </label>
                                    <div className="flex gap-3">
                                        <div className="flex bg-gray-100 rounded-xl p-1 flex-1">
                                            <button
                                                type="button"
                                                onClick={() => setFormData({...formData, is_dry: true, unit: 'kg'})}
                                                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                                                    formData.is_dry
                                                        ? 'bg-white text-emerald-700 shadow-sm'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                Dry (kg, g)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setFormData({...formData, is_dry: false, unit: 'L'})}
                                                className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${
                                                    !formData.is_dry
                                                        ? 'bg-white text-blue-700 shadow-sm'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                Wet (L, mL)
                                            </button>
                                        </div>
                                        <select
                                            value={formData.unit}
                                            onChange={(e) => setFormData({...formData, unit: e.target.value})}
                                            className="px-4 py-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm font-medium min-w-[120px]"
                                            required
                                        >
                                            {getUnitOptions().map(option => (
                                                <option key={option.value} value={option.value}>
                                                    {option.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
 
                                {/* Purchase Entry Calculator */}
                                <div className="rounded-xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 overflow-hidden">
                                    <button type="button"
                                        onClick={() => setShowCostCalc(v => !v)}
                                        className="w-full flex items-center justify-between px-5 py-3.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100/50 transition-colors">
                                        <span className="flex items-center gap-2.5">
                                            <Calculator className="h-5 w-5" /> 
                                            <span>Purchase Entry Calculator</span>
                                        </span>
                                        <span className="text-xs text-emerald-600 font-medium">
                                            {showCostCalc ? 'Hide ▲' : 'Show ▼'}
                                        </span>
                                    </button>
                                    {showCostCalc && (() => {
                                        const result = computePurchase(costCalc, formData.unit);
                                        return (
                                            <div className="px-5 pb-5 pt-2 space-y-4 border-t border-emerald-200 bg-white/50">
                                                {/* Pack Size */}
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-600 mb-2">Pack size</label>
                                                    <div className="flex gap-2">
                                                        <input type="number" min="0" step="any" placeholder="e.g. 500"
                                                            value={costCalc.packSize}
                                                            onChange={e => setCostCalc(p => ({...p, packSize: e.target.value}))}
                                                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white" />
                                                        <select value={costCalc.packUnit}
                                                            onChange={e => setCostCalc(p => ({...p, packUnit: e.target.value}))}
                                                            className="px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm min-w-[80px]">
                                                            {['g','kg','ml','l','pcs'].map(u => <option key={u} value={u}>{u}</option>)}
                                                        </select>
                                                    </div>
                                                </div>
 
                                                {/* Quantity Bought */}
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-600 mb-2">How many packs did you buy?</label>
                                                    <input type="number" min="0" step="any" placeholder="e.g. 3"
                                                        value={costCalc.qtyPacks}
                                                        onChange={e => setCostCalc(p => ({...p, qtyPacks: e.target.value}))}
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white" />
                                                </div>
 
                                                {/* Min Packs Alert */}
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-600 mb-2">
                                                        Alert when below how many packs? <span className="text-gray-400 font-normal">(optional)</span>
                                                    </label>
                                                    <input type="number" min="0" step="any" placeholder="e.g. 2"
                                                        value={costCalc.minPacks}
                                                        onChange={e => setCostCalc(p => ({...p, minPacks: e.target.value}))}
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm bg-white" />
                                                </div>
 
                                                {/* Calculation Result */}
                                                {result && result.stockQty !== null && (
                                                    <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-4">
                                                        <p className="text-xs font-semibold text-emerald-700 mb-2.5">Calculated Values:</p>
                                                        <div className="grid grid-cols-2 gap-3 text-center">
                                                            <div className="bg-white rounded-lg p-3 border border-emerald-100">
                                                                <p className="text-xs text-gray-500 mb-1">Stock</p>
                                                                <p className="text-base font-bold text-gray-900">{result.stockQty.toFixed(2)} {formData.unit}</p>
                                                            </div>
                                                            {result.minStock !== null && (
                                                                <div className="bg-white rounded-lg p-3 border border-emerald-100">
                                                                    <p className="text-xs text-gray-500 mb-1">Min Alert</p>
                                                                    <p className="text-base font-bold text-gray-900">{result.minStock.toFixed(2)} {formData.unit}</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                        <button type="button"
                                                            onClick={() => {
                                                                setFormData(f => ({
                                                                    ...f,
                                                                    quantity: result.stockQty,
                                                                    min_stock: result.minStock ?? f.min_stock
                                                                }));
                                                                setShowCostCalc(false);
                                                            }}
                                                            className="w-full mt-3 px-4 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors">
                                                            Apply to Form
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
 
                                {/* Current Values Summary */}
                                {(formData.quantity > 0 || formData.min_stock !== 1) && (
                                    <div className="bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 rounded-xl p-4">
                                        <p className="text-xs font-semibold text-gray-600 mb-3">Current Values</p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="bg-white rounded-lg p-3 text-center border border-gray-200">
                                                <p className="text-xs text-gray-500 mb-1">Stock</p>
                                                <p className="text-lg font-bold text-gray-900">{Number(formData.quantity).toFixed(2)}</p>
                                                <p className="text-xs text-gray-400">{formData.unit}</p>
                                            </div>
                                            <div className="bg-white rounded-lg p-3 text-center border border-gray-200">
                                                <p className="text-xs text-gray-500 mb-1">Min Alert</p>
                                                <p className="text-lg font-bold text-gray-900">{Number(formData.min_stock).toFixed(2)}</p>
                                                <p className="text-xs text-gray-400">{formData.unit}</p>
                                            </div>
                                        </div>
                                    </div>
                                )}
 
                                {/* Manual Override */}
                                <details className="group">
                                    <summary className="cursor-pointer text-sm text-gray-500 hover:text-gray-700 select-none list-none flex items-center gap-2 py-2 px-3 hover:bg-gray-50 rounded-lg transition-colors">
                                        <span className="group-open:rotate-90 transition-transform inline-block">▶</span>
                                        <span className="font-medium">Enter values manually</span>
                                    </summary>
                                    <div className="mt-3 space-y-4 pl-1">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-600 mb-2">
                                                Current Stock
                                            </label>
                                            <input type="number" step="0.001" min="0"
                                                value={formData.quantity}
                                                onChange={(e) => setFormData({...formData, quantity: parseFloat(e.target.value) || 0})}
                                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm" />
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-xs font-semibold text-gray-600 mb-2">
                                                    Min Stock Alert
                                                </label>
                                                <input type="number" step="0.001" min="0"
                                                    value={formData.min_stock}
                                                    onChange={(e) => setFormData({...formData, min_stock: parseFloat(e.target.value) || 0})}
                                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm" />
                                            </div>
                                            {(formData.unit === 'box' || formData.unit === 'pack') && (
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-600 mb-2">
                                                        Pieces per Box
                                                    </label>
                                                    <input type="number" min="1" step="1" placeholder="e.g. 12"
                                                        value={formData.pieces_per_box ?? ''}
                                                        onChange={(e) => setFormData({...formData, pieces_per_box: e.target.value ? parseInt(e.target.value, 10) : null})}
                                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm" />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </details>
                            </div>
 
                            {/* Footer Buttons */}
                            <div className="sticky bottom-0 bg-gray-50 px-6 py-4 border-t border-gray-200 flex justify-end gap-3 rounded-b-2xl">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowAddModal(false);
                                        setShowEditModal(false);
                                        setFormData({ name: '', unit: 'kg', is_dry: true, pieces_per_box: null, quantity: 0, min_stock: 1, cost_per_unit: 0 });
                                        setCostCalc({ packSize: '', packUnit: 'g', qtyPacks: '', minPacks: '' });
                                        setShowCostCalc(false);
                                    }}
                                    className="px-5 py-2.5 text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors"
                                >
                                    {isLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4" />
                                    )}
                                    {showAddModal ? 'Add Ingredient' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-md w-full">
                        <div className="p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 bg-red-100 rounded-full">
                                    <AlertTriangle className="h-6 w-6 text-red-600" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900">Delete Ingredient</h3>
                                    <p className="text-sm text-gray-500">This action cannot be undone</p>
                                </div>
                            </div>
                            <p className="text-gray-600 mb-6">
                                Are you sure you want to delete <span className="font-semibold">{selectedIngredient?.name}</span>?
                                This will affect all recipes using this ingredient.
                            </p>
                            <div className="flex justify-end gap-3">
                                <button
                                    onClick={() => setShowDeleteModal(false)}
                                    className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleDeleteIngredient}
                                    disabled={isLoading}
                                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-2 disabled:opacity-50"
                                >
                                    {isLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Trash2 className="h-4 w-4" />
                                    )}
                                    Delete
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk Update Modal */}
            {showBulkModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
                        <div className="p-6 border-b border-gray-200">
                            <h3 className="text-lg font-bold text-gray-900">Bulk Stock Update</h3>
                            <p className="text-sm text-gray-500 mt-1">Update multiple ingredients at once</p>
                        </div>
                        <div className="p-6">
                            <table className="w-full">
                                <thead>
                                    <tr className="bg-gray-50">
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Ingredient</th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">Current</th>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500">New Stock</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200">
                                    {ingredients.map(ing => (
                                        <tr key={ing.id}>
                                            <td className="px-4 py-2">
                                                <div className="font-medium">{ing.name}</div>
                                                <div className="text-xs text-gray-500">{ing.unit}</div>
                                            </td>
                                            <td className="px-4 py-2">{ing.quantity}</td>
                                            <td className="px-4 py-2">
                                                <input
                                                    type="number"
                                                    step="0.001"
                                                    min="0"
                                                    value={bulkUpdates.find(u => u.id === ing.id)?.quantity ?? ing.quantity}
                                                    onChange={(e) => {
                                                        const value = parseFloat(e.target.value);
                                                        setBulkUpdates(prev => {
                                                            const existing = prev.findIndex(u => u.id === ing.id);
                                                            if (existing >= 0) {
                                                                const newUpdates = [...prev];
                                                                newUpdates[existing] = { id: ing.id, quantity: value };
                                                                return newUpdates;
                                                            }
                                                            return [...prev, { id: ing.id, quantity: value }];
                                                        });
                                                    }}
                                                    className="w-24 px-2 py-1 border border-gray-300 rounded"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
                            <button
                                onClick={() => {
                                    setShowBulkModal(false);
                                    setBulkUpdates([]);
                                }}
                                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleBulkUpdate}
                                disabled={isLoading || bulkUpdates.length === 0}
                                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
                            >
                                {isLoading ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4" />
                                )}
                                Update Stock
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
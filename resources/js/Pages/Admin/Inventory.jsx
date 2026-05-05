import AdminLayout from '@/Layouts/AdminLayout';
import { Head } from '@inertiajs/react';
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const predefinedCategories = [
    'Vegetables', 'Meat', 'Poultry', 'Seafood', 'Dairy', 'Eggs',
    'Rice & Grains', 'Pasta & Noodles', 'Flour & Baking', 'Sugar & Sweeteners',
    'Spices & Seasonings', 'Oils & Vinegars', 'Sauces & Condiments',
    'Canned Goods', 'Frozen Foods', 'Beverages', 'Bread & Bakery', 'Fruits', 'Herbs', 'Others'
];

const unitOptions = [
    'kg', 'g', 'lb', 'oz',
    'L', 'mL', 'gal', 'fl oz',
    'pcs', 'dozen', 'box', 'bag', 'bottle', 'can', 'jar',
    'cup', 'tbsp', 'tsp', 'pinch'
];

// Modal Component
const Modal = ({ isOpen, onClose, title, subtitle, size = 'md', children }) => {
    if (!isOpen) return null;
    
    const sizeClasses = {
        sm: 'max-w-md',
        md: 'max-w-lg',
        lg: 'max-w-2xl',
        xl: 'max-w-5xl',
        full: 'max-w-6xl'
    };
    
    return (
        <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
                <div className="fixed inset-0 transition-opacity bg-gray-500 bg-opacity-75" onClick={onClose}></div>
                <span className="hidden sm:inline-block sm:align-middle sm:h-screen">&#8203;</span>
                <div className={`inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle ${sizeClasses[size]} w-full`}>
                    <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-white">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-xl font-bold text-gray-900">{title}</h3>
                                {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
                            </div>
                            <button onClick={onClose} className="text-gray-400 hover:text-gray-500 transition-colors">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                    </div>
                    <div className="px-6 py-5 max-h-[calc(90vh-140px)] overflow-y-auto">
                        {children}
                    </div>
                </div>
            </div>
        </div>
    );
};

// Form Components
const Input = ({ label, type = "text", value, onChange, placeholder, required = false, error = null, step = null }) => (
    <div className="mb-4">
        <label className="block text-sm font-semibold text-gray-700 mb-1">
            {label} {required && <span className="text-red-500">*</span>}
        </label>
        <input
            type={type}
            step={step}
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            className={`w-full px-3 py-2.5 border ${error ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white`}
        />
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
);

const Select = ({ label, value, onChange, options, required = false, error = null }) => (
    <div className="mb-4">
        <label className="block text-sm font-semibold text-gray-700 mb-1">
            {label} {required && <span className="text-red-500">*</span>}
        </label>
        <select
            value={value}
            onChange={onChange}
            className={`w-full px-3 py-2.5 border ${error ? 'border-red-500' : 'border-gray-300'} rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition bg-white`}
        >
            {options.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
    </div>
);

const Textarea = ({ label, value, onChange, placeholder, rows = 3 }) => (
    <div className="mb-4">
        <label className="block text-sm font-semibold text-gray-700 mb-1">{label}</label>
        <textarea
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            rows={rows}
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition resize-none bg-white"
        />
    </div>
);

const Button = ({ onClick, children, variant = 'primary', className = '', disabled = false, loading = false }) => {
    const variants = {
        primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm',
        secondary: 'bg-gray-200 text-gray-700 hover:bg-gray-300',
        danger: 'bg-red-600 text-white hover:bg-red-700',
        success: 'bg-green-600 text-white hover:bg-green-700 shadow-sm'
    };
    
    return (
        <button
            onClick={onClick}
            disabled={disabled || loading}
            className={`px-5 py-2.5 rounded-lg font-semibold transition-all duration-200 ${variants[variant]} ${disabled || loading ? 'opacity-50 cursor-not-allowed' : 'transform hover:scale-[1.02]'} ${className}`}
        >
            {loading ? 'Processing...' : children}
        </button>
    );
};

// Ingredient Search with Dropdown Suggestions
const IngredientSearchInput = ({ value, ingredients, onSelect, placeholder = "Type ingredient name..." }) => {
    const [searchText, setSearchText] = useState('');
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const inputRef = useRef(null);
    const suggestionsRef = useRef(null);

    useEffect(() => {
        if (value && ingredients.length > 0) {
            const ingredient = ingredients.find(i => i.id == value);
            if (ingredient) {
                setSearchText(ingredient.name);
            } else {
                setSearchText('');
            }
        } else if (!value) {
            setSearchText('');
        }
    }, [value, ingredients]);

    const handleInputChange = (e) => {
        const text = e.target.value;
        setSearchText(text);
        setSelectedIndex(-1);
        
        if (text.length > 0) {
            const matches = ingredients
                .filter(ing => ing.name.toLowerCase().includes(text.toLowerCase()))
                .slice(0, 3);
            setSuggestions(matches);
            setShowSuggestions(matches.length > 0);
            
            const exactMatch = matches.find(ing => ing.name.toLowerCase() === text.toLowerCase());
            if (exactMatch) {
                onSelect(exactMatch.id);
                setShowSuggestions(false);
            } else {
                onSelect('');
            }
        } else {
            setSuggestions([]);
            setShowSuggestions(false);
            onSelect('');
        }
    };

    const handleSelectSuggestion = (ingredient) => {
        setSearchText(ingredient.name);
        onSelect(ingredient.id);
        setShowSuggestions(false);
        setSelectedIndex(-1);
        inputRef.current?.focus();
    };

    const handleKeyDown = (e) => {
        if (!showSuggestions) return;
        
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex(prev => (prev + 1) % suggestions.length);
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex(prev => (prev - 1 + suggestions.length) % suggestions.length);
                break;
            case 'Enter':
                e.preventDefault();
                if (selectedIndex >= 0 && suggestions[selectedIndex]) {
                    handleSelectSuggestion(suggestions[selectedIndex]);
                }
                break;
            case 'Escape':
                setShowSuggestions(false);
                setSelectedIndex(-1);
                break;
        }
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (inputRef.current && !inputRef.current.contains(event.target) &&
                suggestionsRef.current && !suggestionsRef.current.contains(event.target)) {
                setShowSuggestions(false);
                setSelectedIndex(-1);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative w-full">
            {showSuggestions && suggestions.length > 0 && (
                <div 
                    ref={suggestionsRef}
                    className="absolute z-50 w-full mb-1 bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden"
                    style={{ bottom: '100%' }}
                >
                    {suggestions.map((ing, idx) => (
                        <div
                            key={ing.id}
                            onClick={() => handleSelectSuggestion(ing)}
                            className={`px-4 py-3 cursor-pointer transition-all duration-150 ${
                                idx === selectedIndex ? 'bg-blue-50' : 'hover:bg-gray-50'
                            } ${idx !== suggestions.length - 1 ? 'border-b border-gray-100' : ''}`}
                        >
                            <div className="font-semibold text-gray-900 text-base">{ing.name}</div>
                            <div className="text-sm text-gray-500 mt-1 flex gap-3">
                                <span>Unit: {ing.unit}</span>
                                <span>{ing.category?.name || 'Uncategorized'}</span>
                                <span>Stock: {parseFloat(ing.current_stock || 0).toFixed(3)}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            
            <input
                ref={inputRef}
                type="text"
                value={searchText}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                onFocus={() => {
                    if (searchText.length > 0) {
                        const matches = ingredients
                            .filter(ing => ing.name.toLowerCase().includes(searchText.toLowerCase()))
                            .slice(0, 3);
                        setSuggestions(matches);
                        setShowSuggestions(matches.length > 0);
                    }
                }}
                placeholder={placeholder}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white font-medium"
                autoComplete="off"
            />
        </div>
    );
};

export default function Inventory({ auth, ingredients, items, recentReceipts, stats, alerts,
    stockValue = {}, auditTrail = [], wastageRecords = [], stockLossRecords = [],
    stockReturnRecords = [], stockTakeRecords = [], stockTransferRecords = [] }) {
    const [activeTab, setActiveTab] = useState('ingredients');
    const [showAddIngredient, setShowAddIngredient] = useState(false);
    const [showEditIngredient, setShowEditIngredient] = useState(false);
    const [showBulkUpdate, setShowBulkUpdate] = useState(false);
    const [showRecipeModal, setShowRecipeModal] = useState(false);

    const [showStockReturn, setShowStockReturn] = useState(false);
    const [showStockTake, setShowStockTake] = useState(false);
    const [showStockLoss, setShowStockLoss] = useState(false);
    const [showStockTransfer, setShowStockTransfer] = useState(false);
    const [showWastage, setShowWastage] = useState(false);

    const [liveAuditTrail, setLiveAuditTrail] = useState(auditTrail);
    const [liveWastageRecords, setLiveWastageRecords] = useState(wastageRecords);
    const [liveStockLossRecords, setLiveStockLossRecords] = useState(stockLossRecords);
    const [liveStockReturnRecords, setLiveStockReturnRecords] = useState(stockReturnRecords);
    const [liveStockTakeRecords, setLiveStockTakeRecords] = useState(stockTakeRecords);
    const [liveStockTransferRecords, setLiveStockTransferRecords] = useState(stockTransferRecords);

    const [stockReturnForm, setStockReturnForm] = useState({ ingredient_id: '', pool: 'resto', quantity: '', reason: '', notes: '' });
    const [stockLossForm, setStockLossForm] = useState({ ingredient_id: '', pool: 'resto', quantity: '', loss_type: 'spoilage', notes: '' });
    const [stockTransferForm, setStockTransferForm] = useState({ ingredient_id: '', from_pool: 'resto', to_pool: 'kitchen', quantity: '', notes: '' });
    const [wastageForm, setWastageForm] = useState({ ingredient_id: '', pool: 'resto', quantity: '', wastage_reason: '', notes: '' });
    const [stockTakeItems, setStockTakeItems] = useState([{ ingredient_id: '', pool: 'resto', counted_quantity: '' }]);
    const [stockTakeLabel, setStockTakeLabel] = useState('');
    const [stockMgmtError, setStockMgmtError] = useState(null);
    const [stockMgmtLoading, setStockMgmtLoading] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [ingredientList, setIngredientList] = useState(ingredients || []);
    const [itemList, setItemList] = useState(items || []);
    const [checkingItem, setCheckingItem] = useState(null);
    const [checkQuantity, setCheckQuantity] = useState(1);
    const [checkResult, setCheckResult] = useState(null);
    const [openDropdown, setOpenDropdown] = useState(null);
    const [customCategory, setCustomCategory] = useState(false);
    const [formErrors, setFormErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState(null);
    
    const [ingredientsPage, setIngredientsPage] = useState(1);
    const [recipesPage, setRecipesPage] = useState(1);
    const [receiptsPage, setReceiptsPage] = useState(1);
    const [itemsPerPage] = useState(10);
    
    const [searchTerm, setSearchTerm] = useState('');
    const [filterStatus, setFilterStatus] = useState('all');
    const [filterCategory, setFilterCategory] = useState('all');
    const [filterPool, setFilterPool] = useState('all');
    
    const allFilterCategories = [...new Set([...predefinedCategories, ...ingredientList.map(ing => ing.category?.name).filter(c => c)])];
    
    const [newIngredient, setNewIngredient] = useState({
        name: '',
        unit: 'kg',
        category_id: '',
        min_stock: 0,
        cost_per_unit: 0
    });
    
    const [editIngredientData, setEditIngredientData] = useState({
        id: null,
        name: '',
        unit: 'kg',
        category_id: '',
        min_stock: 0,
        current_stock: 0,
        pool: '',
        cost_per_unit: 0
    });
    
    const [bulkData, setBulkData] = useState({
        receipt_number: '',
        supplier_name: '',
        receipt_date: new Date().toISOString().split('T')[0],
        notes: '',
        pool: 'resto',
        items: [{ ingredient_id: '', quantity: '', cost_per_unit: '' }]
    });
    
    const [receiptPreview, setReceiptPreview] = useState(null);
    
    const [recipeData, setRecipeData] = useState({
        ingredients: []
    });
    
    useEffect(() => {
        loadIngredients();
    }, []);
    
    useEffect(() => {
        if (showBulkUpdate) {
            const validItems = bulkData.items.filter(item => item.ingredient_id && item.quantity && item.cost_per_unit);
            if (validItems.length > 0) {
                const total = validItems.reduce((sum, item) => {
                    return sum + (parseFloat(item.quantity) || 0) * (parseFloat(item.cost_per_unit) || 0);
                }, 0);
                setReceiptPreview({
                    itemCount: validItems.length,
                    totalAmount: total,
                    items: validItems.map(item => {
                        const ingredient = ingredientList.find(i => i.id == item.ingredient_id);
                        return {
                            name: ingredient?.name || 'Unknown',
                            quantity: item.quantity,
                            cost: item.cost_per_unit,
                            subtotal: (parseFloat(item.quantity) || 0) * (parseFloat(item.cost_per_unit) || 0)
                        };
                    })
                });
            } else {
                setReceiptPreview(null);
            }
        }
    }, [bulkData.items, ingredientList, showBulkUpdate]);
    
    const loadIngredients = async () => {
        try {
            const response = await axios.get('/admin/inventory/ingredients');
            if (response.data.success) {
                setIngredientList(response.data.ingredients);
            }
        } catch (error) {
            console.error('Failed to load ingredients:', error);
        }
    };
    
    const validateIngredient = (data) => {
        const errors = {};
        if (!data.name) errors.name = 'Ingredient name is required';
        if (!data.unit) errors.unit = 'Please select a unit of measurement';
        if (data.cost_per_unit < 0) errors.cost_per_unit = 'Cost per unit cannot be negative';
        if (data.min_stock < 0) errors.min_stock = 'Minimum stock cannot be negative';
        return errors;
    };
    
    const filteredIngredients = ingredientList.filter(ing => {
        const matchesSearch = ing.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                              (ing.category?.name && ing.category.name.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesCategory = filterCategory === 'all' || ing.category?.name === filterCategory;
        
        let matchesStatus = true;
        const stock = parseFloat(ing.current_stock || ing.quantity || 0);
        const minStock = parseFloat(ing.min_stock || 0);
        
        if (filterStatus === 'low') matchesStatus = stock > 0 && stock <= minStock;
        else if (filterStatus === 'out') matchesStatus = stock <= 0;
        else if (filterStatus === 'good') matchesStatus = stock > minStock;
        
        let matchesPool = true;
        if (filterPool === 'resto') matchesPool = ing.pool === 'resto';
        else if (filterPool === 'kitchen') matchesPool = ing.pool === 'kitchen';
        
        return matchesSearch && matchesStatus && matchesCategory && matchesPool;
    });
    
    const ingredientIndexLast = ingredientsPage * itemsPerPage;
    const ingredientIndexFirst = ingredientIndexLast - itemsPerPage;
    const currentIngredients = filteredIngredients.slice(ingredientIndexFirst, ingredientIndexLast);
    const ingredientTotalPages = Math.ceil(filteredIngredients.length / itemsPerPage);
    
    const recipeIndexLast = recipesPage * itemsPerPage;
    const recipeIndexFirst = recipeIndexLast - itemsPerPage;
    const currentRecipes = itemList.slice(recipeIndexFirst, recipeIndexLast);
    const recipeTotalPages = Math.ceil(itemList.length / itemsPerPage);
    
    const receiptIndexLast = receiptsPage * itemsPerPage;
    const receiptIndexFirst = receiptIndexLast - itemsPerPage;
    const currentReceipts = (recentReceipts || []).slice(receiptIndexFirst, receiptIndexLast);
    const receiptTotalPages = Math.ceil((recentReceipts || []).length / itemsPerPage);
    
    const addIngredient = async () => {
        const errors = validateIngredient(newIngredient);
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        
        try {
            const response = await axios.post('/admin/inventory/ingredients', {
                name: newIngredient.name,
                unit: newIngredient.unit,
                category_id: newIngredient.category_id || null,
                min_stock: parseFloat(newIngredient.min_stock) || 0,
                cost_per_unit: parseFloat(newIngredient.cost_per_unit) || 0
            });
            if (response.data.success) {
                setShowAddIngredient(false);
                setNewIngredient({ name: '', unit: 'kg', category_id: '', min_stock: 0, cost_per_unit: 0 });
                setCustomCategory(false);
                setFormErrors({});
                loadIngredients();
                setSuccessMessage('Ingredient added successfully!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (error) {
            setFormErrors({ submit: error.response?.data?.message || 'Failed to add ingredient' });
        }
    };
    
    const updateIngredient = async () => {
        try {
            const response = await axios.put(`/admin/inventory/ingredients/${editIngredientData.id}`, {
                name: editIngredientData.name,
                unit: editIngredientData.unit,
                category_id: editIngredientData.category_id || null,
                min_stock: parseFloat(editIngredientData.min_stock) || 0,
                cost_per_unit: parseFloat(editIngredientData.cost_per_unit) || 0
            });
            if (response.data.success) {
                setShowEditIngredient(false);
                setFormErrors({});
                loadIngredients();
                setSuccessMessage('Ingredient updated successfully!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (error) {
            setFormErrors({ submit: error.response?.data?.message || 'Failed to update ingredient' });
        }
    };
    
    const deleteIngredient = async (ingredient) => {
        if (confirm(`Are you sure you want to delete "${ingredient.name}"? This cannot be undone.`)) {
            try {
                const response = await axios.delete(`/admin/inventory/ingredients/${ingredient.id}`);
                if (response.data.success) {
                    loadIngredients();
                    setSuccessMessage('Ingredient deleted successfully!');
                    setTimeout(() => setSuccessMessage(null), 3000);
                }
            } catch (error) {
                alert('Error: ' + error.response?.data?.message);
            }
        }
        setOpenDropdown(null);
    };
    
    const openEditModal = (ingredient) => {
        setEditIngredientData({
            id: ingredient.id,
            name: ingredient.name,
            unit: ingredient.unit,
            category_id: ingredient.category_id || '',
            min_stock: ingredient.min_stock,
            current_stock: ingredient.current_stock,
            pool: ingredient.pool,
            cost_per_unit: ingredient.cost_per_unit || 0
        });
        setShowEditIngredient(true);
        setOpenDropdown(null);
        setFormErrors({});
    };
    
    const submitBulkUpdate = async () => {
        const validItems = bulkData.items.filter(item => item.ingredient_id && item.quantity && item.cost_per_unit);
        
        if (validItems.length === 0) {
            setFormErrors({ items: 'Please add at least one item' });
            return;
        }
        
        setIsSubmitting(true);
        
        try {
            const response = await axios.post('/admin/inventory/bulk-stock', bulkData);
            if (response.data.success) {
                setShowBulkUpdate(false);
                setBulkData({
                    receipt_number: '',
                    supplier_name: '',
                    receipt_date: new Date().toISOString().split('T')[0],
                    notes: '',
                    pool: 'resto',
                    items: [{ ingredient_id: '', quantity: '', cost_per_unit: '' }]
                });
                setFormErrors({});
                await loadIngredients();
                setSuccessMessage(`Stock updated successfully! Receipt #${response.data.receipt.receipt_number} created.`);
                setTimeout(() => setSuccessMessage(null), 5000);
                window.location.reload();
            }
        } catch (error) {
            setFormErrors({ submit: error.response?.data?.message || 'Failed to update stock' });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const addBulkItem = () => {
        setBulkData({
            ...bulkData,
            items: [...bulkData.items, { ingredient_id: '', quantity: '', cost_per_unit: '' }]
        });
    };
    
    const updateBulkItem = (index, field, value) => {
        const newItems = [...bulkData.items];
        newItems[index][field] = value;
        setBulkData({ ...bulkData, items: newItems });
    };
    
    const handleBulkIngredientSelect = (index, ingredientId) => {
        updateBulkItem(index, 'ingredient_id', ingredientId);
    };
    
    const removeBulkItem = (index) => {
        const newItems = bulkData.items.filter((_, i) => i !== index);
        setBulkData({ ...bulkData, items: newItems });
    };
    
    const clearAllItems = () => {
        if (confirm('Clear all items?')) {
            setBulkData({
                ...bulkData,
                items: [{ ingredient_id: '', quantity: '', cost_per_unit: '' }]
            });
        }
    };
    
    const openRecipeModal = async (item) => {
        setSelectedItem(item);
        try {
            const response = await axios.get(`/admin/inventory/items/${item.id}/recipe`);
            if (response.data.success) {
                const existingIngredients = response.data.item.ingredients?.map(ing => ({
                    id: ing.id,
                    name: ing.name,
                    quantity_required: ing.pivot?.quantity_required || 0,
                    unit: ing.unit
                })) || [];
                setRecipeData({ ingredients: existingIngredients });
            }
        } catch (error) {
            setRecipeData({ ingredients: [] });
        }
        setShowRecipeModal(true);
    };
    
    const addRecipeIngredient = () => {
        setRecipeData({
            ...recipeData,
            ingredients: [...recipeData.ingredients, { id: '', quantity_required: 0, name: '', unit: '' }]
        });
    };
    
    const updateRecipeIngredient = (index, field, value) => {
        const newIngredients = [...recipeData.ingredients];
        if (field === 'id') {
            const selectedIng = ingredientList.find(i => i.id == value);
            newIngredients[index] = {
                ...newIngredients[index],
                id: value,
                name: selectedIng?.name || '',
                unit: selectedIng?.unit || ''
            };
        } else {
            newIngredients[index][field] = value;
        }
        setRecipeData({ ...recipeData, ingredients: newIngredients });
    };
    
    const removeRecipeIngredient = (index) => {
        const newIngredients = recipeData.ingredients.filter((_, i) => i !== index);
        setRecipeData({ ...recipeData, ingredients: newIngredients });
    };
    
    const saveRecipe = async () => {
        const validIngredients = recipeData.ingredients.filter(ing => ing.id && ing.quantity_required > 0);
        
        if (validIngredients.length === 0) {
            setFormErrors({ ingredients: 'Please add at least one ingredient' });
            return;
        }
        
        try {
            const response = await axios.post(`/admin/inventory/items/${selectedItem.id}/recipe`, {
                ingredients: validIngredients
            });
            if (response.data.success) {
                setShowRecipeModal(false);
                const updatedItems = itemList.map(item => 
                    item.id === selectedItem.id ? { ...item, has_recipe: true } : item
                );
                setItemList(updatedItems);
                setFormErrors({});
                setSuccessMessage('Recipe saved successfully!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (error) {
            setFormErrors({ submit: error.response?.data?.message || 'Failed to save recipe' });
        }
    };
    
    const checkAvailability = async (item) => {
        try {
            const response = await axios.get(`/admin/inventory/items/${item.id}/check`, {
                params: { quantity: checkQuantity }
            });
            setCheckResult(response.data);
            setCheckingItem(item);
        } catch (error) {
            alert('Error checking availability: ' + error.response?.data?.message);
        }
    };

    const submitStockReturn = async () => {
        setStockMgmtError(null); setStockMgmtLoading(true);
        try {
            const res = await axios.post('/admin/inventory/stock-returns', stockReturnForm);
            if (res.data.success) {
                setIngredientList(res.data.ingredients || ingredientList);
                const r = await axios.get('/admin/inventory/stock-returns'); if (r.data.success) setLiveStockReturnRecords(r.data.records);
                setShowStockReturn(false);
                setStockReturnForm({ ingredient_id: '', pool: 'resto', quantity: '', reason: '', notes: '' });
                setSuccessMessage('Stock return recorded successfully!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (e) { setStockMgmtError(e.response?.data?.message || 'Failed'); }
        finally { setStockMgmtLoading(false); }
    };

    const submitStockLoss = async () => {
        setStockMgmtError(null); setStockMgmtLoading(true);
        try {
            const res = await axios.post('/admin/inventory/stock-losses', stockLossForm);
            if (res.data.success) {
                setIngredientList(res.data.ingredients || ingredientList);
                const r = await axios.get('/admin/inventory/stock-losses'); if (r.data.success) setLiveStockLossRecords(r.data.records);
                setShowStockLoss(false);
                setStockLossForm({ ingredient_id: '', pool: 'resto', quantity: '', loss_type: 'spoilage', notes: '' });
                setSuccessMessage('Stock loss recorded!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (e) { setStockMgmtError(e.response?.data?.message || 'Failed'); }
        finally { setStockMgmtLoading(false); }
    };

    const submitStockTransfer = async () => {
        setStockMgmtError(null); setStockMgmtLoading(true);
        try {
            const res = await axios.post('/admin/inventory/stock-transfers', stockTransferForm);
            if (res.data.success) {
                setIngredientList(res.data.ingredients || ingredientList);
                const r = await axios.get('/admin/inventory/stock-transfers'); if (r.data.success) setLiveStockTransferRecords(r.data.records);
                setShowStockTransfer(false);
                setStockTransferForm({ ingredient_id: '', from_pool: 'resto', to_pool: 'kitchen', quantity: '', notes: '' });
                setSuccessMessage('Stock transferred successfully!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (e) { setStockMgmtError(e.response?.data?.message || 'Failed'); }
        finally { setStockMgmtLoading(false); }
    };

    const submitWastage = async () => {
        setStockMgmtError(null); setStockMgmtLoading(true);
        try {
            const res = await axios.post('/admin/inventory/wastage', wastageForm);
            if (res.data.success) {
                setIngredientList(res.data.ingredients || ingredientList);
                const r = await axios.get('/admin/inventory/wastage'); if (r.data.success) setLiveWastageRecords(r.data.records);
                setShowWastage(false);
                setWastageForm({ ingredient_id: '', pool: 'resto', quantity: '', wastage_reason: '', notes: '' });
                setSuccessMessage('Wastage recorded!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (e) { setStockMgmtError(e.response?.data?.message || 'Failed'); }
        finally { setStockMgmtLoading(false); }
    };

    const submitStockTake = async () => {
        const valid = stockTakeItems.filter(i => i.ingredient_id && i.counted_quantity !== '');
        if (!valid.length) { setStockMgmtError('Add at least one item.'); return; }
        setStockMgmtError(null); setStockMgmtLoading(true);
        try {
            const res = await axios.post('/admin/inventory/stock-takes', { batch_label: stockTakeLabel, items: valid });
            if (res.data.success) {
                setIngredientList(res.data.ingredients || ingredientList);
                const r = await axios.get('/admin/inventory/stock-takes'); if (r.data.success) setLiveStockTakeRecords(r.data.records);
                const at = await axios.get('/admin/inventory/audit-trail'); if (at.data.success) setLiveAuditTrail(at.data.records);
                setShowStockTake(false);
                setStockTakeItems([{ ingredient_id: '', pool: 'resto', counted_quantity: '' }]);
                setStockTakeLabel('');
                setSuccessMessage('Stock take completed!');
                setTimeout(() => setSuccessMessage(null), 3000);
            }
        } catch (e) { setStockMgmtError(e.response?.data?.message || 'Failed'); }
        finally { setStockMgmtLoading(false); }
    };

    const addStockTakeItem = () => setStockTakeItems([...stockTakeItems, { ingredient_id: '', pool: 'resto', counted_quantity: '' }]);
    const removeStockTakeItem = (i) => setStockTakeItems(stockTakeItems.filter((_, idx) => idx !== i));
    const updateStockTakeItem = (i, field, val) => { const arr = [...stockTakeItems]; arr[i][field] = val; setStockTakeItems(arr); };

    const reasonLabel = (reason) => ({
        purchase: '📦 Purchase', initial_stock: '🆕 Initial', manual_adjustment: '✏️ Manual Adj.',
        stock_return: '↩️ Return', stock_take: '📋 Stock Take', stock_loss: '⚠️ Loss',
        stock_transfer_out: '➡️ Transfer Out', stock_transfer_in: '⬅️ Transfer In',
        wastage: '🗑️ Wastage', recipe_usage: '🍳 Used in Recipe',
    }[reason] || reason);
    
    const getStatusColor = (stock, minStock) => {
        const currentStock = parseFloat(stock || 0);
        const min = parseFloat(minStock || 0);
        if (currentStock <= 0) return 'bg-red-100 text-red-800';
        if (currentStock <= min) return 'bg-yellow-100 text-yellow-800';
        return 'bg-green-100 text-green-800';
    };
    
    const getStatusText = (stock, minStock) => {
        const currentStock = parseFloat(stock || 0);
        const min = parseFloat(minStock || 0);
        if (currentStock <= 0) return 'Out of Stock';
        if (currentStock <= min) return 'Low Stock';
        return 'In Stock';
    };
    
    const formatPrice = (priceRange, currentPrice) => {
        if (priceRange && priceRange.min !== undefined && priceRange.max !== undefined && priceRange.min !== priceRange.max) {
            return `₱${priceRange.min.toFixed(2)} - ₱${priceRange.max.toFixed(2)}`;
        }
        if (priceRange && priceRange.single) {
            return `₱${priceRange.single.toFixed(2)}`;
        }
        return `₱${parseFloat(currentPrice || 0).toFixed(2)}`;
    };
    
    const Pagination = ({ currentPage, totalPages, onPageChange, totalItems }) => (
        <div className="flex justify-between items-center mt-4 pt-4 border-t border-gray-200">
            <div className="text-sm text-gray-500">
                Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, totalItems)} of {totalItems} items
            </div>
            <div className="flex gap-2">
                <button
                    onClick={() => onPageChange(prev => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className={`px-3 py-1 rounded-md border ${currentPage === 1 ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                    Previous
                </button>
                <div className="flex gap-1">
                    {[...Array(Math.min(5, totalPages))].map((_, idx) => {
                        let pageNum;
                        if (totalPages <= 5) {
                            pageNum = idx + 1;
                        } else if (currentPage <= 3) {
                            pageNum = idx + 1;
                        } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + idx;
                        } else {
                            pageNum = currentPage - 2 + idx;
                        }
                        
                        return (
                            <button
                                key={pageNum}
                                onClick={() => onPageChange(pageNum)}
                                className={`w-8 h-8 rounded-md transition ${currentPage === pageNum ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50 border'}`}
                            >
                                {pageNum}
                            </button>
                        );
                    })}
                </div>
                <button
                    onClick={() => onPageChange(prev => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className={`px-3 py-1 rounded-md border ${currentPage === totalPages ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                >
                    Next
                </button>
            </div>
        </div>
    );
    
    return (
        <AdminLayout user={auth.user} header="Inventory Management">
            <Head title="Inventory Management" />
            
            <div className="space-y-6">
                {/* Success Message */}
                {successMessage && (
                    <div className="fixed top-4 right-4 z-50 bg-green-50 border border-green-200 rounded-lg p-4 shadow-lg animate-slide-in">
                        <div className="flex items-center gap-2">
                            <span className="text-green-600 text-lg">✓</span>
                            <p className="text-green-800 text-sm font-medium">{successMessage}</p>
                        </div>
                    </div>
                )}
                
                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
                        <div className="text-sm text-gray-500">Total Ingredients</div>
                        <div className="text-2xl font-bold text-gray-900">{stats?.total_ingredients || ingredientList.length}</div>
                    </div>
                    <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
                        <div className="text-sm text-yellow-600">Low Stock</div>
                        <div className="text-2xl font-bold text-yellow-600">{stats?.low_stock_count || ingredientList.filter(i => parseFloat(i.current_stock || 0) > 0 && parseFloat(i.current_stock || 0) <= parseFloat(i.min_stock || 0)).length}</div>
                    </div>
                    <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
                        <div className="text-sm text-red-600">Out of Stock</div>
                        <div className="text-2xl font-bold text-red-600">{stats?.out_of_stock_count || ingredientList.filter(i => parseFloat(i.current_stock || 0) <= 0).length}</div>
                    </div>
                    <div className="bg-white rounded-lg border border-gray-200 p-5 shadow-sm">
                        <div className="text-sm text-green-600">Total Value</div>
                        <div className="text-2xl font-bold text-green-600">₱{Math.floor(stats?.total_value || ingredientList.reduce((sum, i) => sum + (parseFloat(i.current_stock || 0) * parseFloat(i.cost_per_unit || 0)), 0)).toLocaleString()}</div>
                    </div>
                </div>
                
                {/* Alerts */}
                {ingredientList.filter(i => parseFloat(i.current_stock || 0) <= parseFloat(i.min_stock || 0)).length > 0 && (
                    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                        <h3 className="font-semibold text-yellow-800 mb-2">⚠️ Stock Alerts</h3>
                        <div>
                            <span className="text-sm font-medium text-yellow-700">Low/Out of Stock:</span>
                            <div className="flex flex-wrap gap-2 mt-1">
                                {ingredientList.filter(i => parseFloat(i.current_stock || 0) <= parseFloat(i.min_stock || 0)).slice(0, 10).map(alert => (
                                    <button
                                        key={alert.id}
                                        onClick={() => openEditModal(alert)}
                                        className="px-2 py-1 bg-yellow-100 text-yellow-700 rounded-md text-sm hover:bg-yellow-200 transition"
                                    >
                                        {alert.name} ({parseFloat(alert.current_stock || 0).toFixed(3)} left)
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
                
                {/* Main Content */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm">
                    <div className="border-b border-gray-200 bg-gray-50">
                        <div className="flex gap-0 px-5 overflow-x-auto">
                            {[
                                { id: 'ingredients', label: `Ingredients (${ingredientList.length})` },
                                { id: 'stock_value', label: '💰 Stock Value' },
                                { id: 'recipes', label: `Item Recipes (${itemList.length})` },
                                { id: 'receipts', label: `Purchase History (${recentReceipts?.length || 0})` },
                                { id: 'stock_return', label: '↩️ Stock Return' },
                                { id: 'stock_take', label: '📋 Stock Take' },
                                { id: 'stock_loss', label: '⚠️ Stock Loss' },
                                { id: 'stock_transfer', label: '🔄 Stock Transfer' },
                                { id: 'audit_trail', label: '🔍 Audit Trail' },
                                { id: 'wastage', label: '🗑️ Wastage' },
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`py-3 px-3 font-medium text-sm whitespace-nowrap transition border-b-2 ${activeTab === tab.id ? 'text-blue-600 border-blue-600' : 'text-gray-500 border-transparent hover:text-gray-700'}`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    
                    {activeTab === 'ingredients' && (
                        <div className="p-5">
                            <div className="flex justify-between items-center mb-5 flex-wrap gap-3">
                                <h2 className="text-lg font-semibold text-gray-900">Ingredients List</h2>
                                <div className="flex gap-2">
                                    <Button onClick={() => setShowBulkUpdate(true)} variant="success">
                                        📦 Bulk Update
                                    </Button>
                                    <Button onClick={() => setShowAddIngredient(true)} variant="primary">
                                        + Add Ingredient
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="flex flex-wrap gap-3 mb-5">
                                <div className="flex-1 min-w-[200px]">
                                    <input 
                                        type="text" 
                                        placeholder="🔍 Search ingredients..." 
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                                        value={searchTerm} 
                                        onChange={(e) => { setSearchTerm(e.target.value); setIngredientsPage(1); }} 
                                    />
                                </div>
                                <select className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white" value={filterCategory} onChange={(e) => { setFilterCategory(e.target.value); setIngredientsPage(1); }}>
                                    <option value="all">All Categories</option>
                                    {allFilterCategories.sort().map(cat => (<option key={cat} value={cat}>{cat}</option>))}
                                </select>
                                <select className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white" value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setIngredientsPage(1); }}>
                                    <option value="all">All Status</option>
                                    <option value="good">In Stock</option>
                                    <option value="low">Low Stock</option>
                                    <option value="out">Out of Stock</option>
                                </select>
                                <select className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white" value={filterPool} onChange={(e) => { setFilterPool(e.target.value); setIngredientsPage(1); }}>
                                    <option value="all">All Pools</option>
                                    <option value="resto">Restaurant</option>
                                    <option value="kitchen">Kitchen</option>
                                </select>
                            </div>
                            
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 border-b border-gray-200">
                                        <tr>
                                            <th className="px-4 py-3 text-left font-semibold text-gray-600">Name</th>
                                            <th className="px-4 py-3 text-left font-semibold text-gray-600">Category</th>
                                            <th className="px-4 py-3 text-left font-semibold text-gray-600">Unit</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Pool</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Stock</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Price</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Total Price</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Min Stock</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Status</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {currentIngredients.map(ing => {
                                            const stock = parseFloat(ing.current_stock || 0);
                                            const minStock = parseFloat(ing.min_stock || 0);
                                            return (
                                                <tr key={ing.id} className="hover:bg-gray-50 transition">
                                                    <td className="px-4 py-3 font-medium text-gray-900">{ing.name}</td>
                                                    <td className="px-4 py-3 text-gray-600">{ing.category?.name || '—'}</td>
                                                    <td className="px-4 py-3 text-gray-600">{ing.unit}</td>
                                                    <td className="px-4 py-3 text-center">
                                                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${ing.pool === 'resto' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                                            {ing.pool === 'resto' ? 'Restaurant' : 'Kitchen'}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-center font-mono font-medium">{stock.toFixed(3)}</td>
                                                    <td className="px-4 py-3 text-center font-medium text-green-600">{formatPrice(ing.price_range, ing.cost_per_unit)}</td>
                                                    <td className="px-4 py-3 text-center font-bold text-blue-600">
                                                        ₱{(stock * parseFloat(ing.cost_per_unit || 0)).toFixed(2)}
                                                    </td>
                                                    <td className="px-4 py-3 text-center font-mono">{minStock.toFixed(3)}</td>
                                                    <td className="px-4 py-3 text-center">
                                                        <span className={`inline-block px-2 py-1 rounded text-xs font-medium ${getStatusColor(stock, minStock)}`}>
                                                            {getStatusText(stock, minStock)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-center relative">
                                                        <button onClick={() => setOpenDropdown(openDropdown === ing.id ? null : ing.id)} className="text-gray-400 hover:text-gray-600 p-1">
                                                            •••
                                                        </button>
                                                        {openDropdown === ing.id && (
                                                            <div className="absolute right-0 mt-2 w-32 bg-white border border-gray-200 rounded-md shadow-lg z-10">
                                                                <button onClick={() => openEditModal(ing)} className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50">
                                                                    ✏️ Edit
                                                                </button>
                                                                <button onClick={() => deleteIngredient(ing)} className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-gray-50">
                                                                    🗑️ Delete
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {currentIngredients.length === 0 && (
                                            <tr>
                                                <td colSpan="10" className="text-center py-12 text-gray-400">
                                                    No ingredients found. Click "Add Ingredient" to get started.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            
                            {ingredientTotalPages > 1 && (
                                <Pagination currentPage={ingredientsPage} totalPages={ingredientTotalPages} onPageChange={setIngredientsPage} totalItems={filteredIngredients.length} />
                            )}
                        </div>
                    )}
                    
                    {activeTab === 'recipes' && (
                        <div className="p-5">
                            <div className="mb-5">
                                <h2 className="text-lg font-semibold text-gray-900">Item Recipes</h2>
                                <p className="text-sm text-gray-500 mt-1">Define which ingredients are needed for each menu item</p>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {currentRecipes.map(item => (
                                    <div key={item.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition">
                                        <h3 className="font-semibold text-gray-900">{item.name}</h3>
                                        <p className="text-sm text-gray-500 mt-1">{item.category?.name || 'Uncategorized'}</p>
                                        <div className="mt-2">
                                            {item.has_recipe ? (
                                                <span className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded">✓ Recipe configured</span>
                                            ) : (
                                                <span className="text-xs text-red-600 bg-red-50 px-2 py-1 rounded">✗ No recipe yet</span>
                                            )}
                                        </div>
                                        <div className="flex gap-2 mt-3">
                                            <Button onClick={() => openRecipeModal(item)} variant="primary" className="flex-1 text-sm py-1.5">
                                                {item.has_recipe ? '📝 Edit Recipe' : '+ Add Recipe'}
                                            </Button>
                                            <Button onClick={() => checkAvailability(item)} variant="secondary" className="flex-1 text-sm py-1.5">
                                                🔍 Check Stock
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {recipeTotalPages > 1 && (
                                <div className="flex justify-between items-center mt-5 pt-4 border-t border-gray-200">
                                    <div className="text-sm text-gray-500">
                                        Showing {((recipesPage - 1) * itemsPerPage) + 1} to {Math.min(recipesPage * itemsPerPage, itemList.length)} of {itemList.length} items
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => setRecipesPage(prev => Math.max(prev - 1, 1))} disabled={recipesPage === 1} className="px-3 py-1 rounded-md border disabled:opacity-50">Previous</button>
                                        <span className="px-3 py-1 text-sm">Page {recipesPage} of {recipeTotalPages}</span>
                                        <button onClick={() => setRecipesPage(prev => Math.min(prev + 1, recipeTotalPages))} disabled={recipesPage === recipeTotalPages} className="px-3 py-1 rounded-md border disabled:opacity-50">Next</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                    
                    {activeTab === 'receipts' && (
                        <div className="p-5">
                            <div className="flex justify-between items-center mb-5">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900">Purchase History</h2>
                                    <p className="text-sm text-gray-500 mt-1">Record of all stock purchases</p>
                                </div>
                                <Button onClick={() => setShowBulkUpdate(true)} variant="success">
                                    + New Purchase
                                </Button>
                            </div>
                            <div className="space-y-3">
                                {currentReceipts.map(receipt => (
                                    <div key={receipt.id} className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition">
                                        <div className="flex justify-between items-start">
                                            <div className="flex-1">
                                                <div className="flex items-center gap-2 mb-2">
                                                    <span className="font-semibold text-gray-900">{receipt.receipt_number || `Receipt #${receipt.id}`}</span>
                                                    <span className={`text-xs px-2 py-0.5 rounded ${receipt.pool?.code === 'resto' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                                                        {receipt.pool?.name || 'Restaurant'}
                                                    </span>
                                                </div>
                                                <div className="text-sm text-gray-500 space-y-0.5">
                                                    {receipt.supplier_name && <div>📦 Supplier: {receipt.supplier_name}</div>}
                                                    <div>📅 Date: {receipt.receipt_date}</div>
                                                    <div>📋 Items: {receipt.items?.length || 0}</div>
                                                </div>
                                                {receipt.items && receipt.items.length > 0 && (
                                                    <div className="mt-2 flex flex-wrap gap-1">
                                                        {receipt.items.slice(0, 3).map(item => (
                                                            <span key={item.id} className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                                                                {item.ingredient?.name} ({parseFloat(item.quantity).toFixed(3)})
                                                            </span>
                                                        ))}
                                                        {receipt.items.length > 3 && (
                                                            <span className="text-xs text-gray-400">+{receipt.items.length - 3} more</span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-right">
                                                <div className="text-xl font-bold text-green-600">₱{Math.floor(receipt.total_amount || 0).toLocaleString()}</div>
                                                <div className="text-xs text-gray-400 mt-1">👤 By: {receipt.user?.name || 'Unknown'}</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(!recentReceipts || recentReceipts.length === 0) && (
                                    <div className="text-center py-12 text-gray-400">No purchase receipts yet.</div>
                                )}
                            </div>
                            {receiptTotalPages > 1 && (
                                <div className="flex justify-between items-center mt-5 pt-4 border-t border-gray-200">
                                    <div className="text-sm text-gray-500">
                                        Showing {((receiptsPage - 1) * itemsPerPage) + 1} to {Math.min(receiptsPage * itemsPerPage, recentReceipts?.length || 0)} of {recentReceipts?.length || 0} receipts
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => setReceiptsPage(prev => Math.max(prev - 1, 1))} disabled={receiptsPage === 1} className="px-3 py-1 rounded-md border disabled:opacity-50">Previous</button>
                                        <span className="px-3 py-1 text-sm">Page {receiptsPage} of {receiptTotalPages}</span>
                                        <button onClick={() => setReceiptsPage(prev => Math.min(prev + 1, receiptTotalPages))} disabled={receiptsPage === receiptTotalPages} className="px-3 py-1 rounded-md border disabled:opacity-50">Next</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Stock Value Tab */}
                    {activeTab === 'stock_value' && (
                        <div className="p-5">
                            <div className="flex justify-between items-center mb-5">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900">💰 Stock Value</h2>
                                    <p className="text-sm text-gray-500 mt-1">Total monetary value of current inventory</p>
                                </div>
                                <div className="text-right">
                                    <div className="text-3xl font-bold text-green-600">₱{Math.floor(ingredientList.reduce((sum, i) => sum + (parseFloat(i.current_stock || 0) * parseFloat(i.cost_per_unit || 0)), 0)).toLocaleString()}</div>
                                    <div className="text-xs text-gray-400">Total Inventory Value</div>
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead className="bg-gray-50 border-b border-gray-200">
                                        <tr>
                                            <th className="px-4 py-3 text-left font-semibold text-gray-600">Ingredient</th>
                                            <th className="px-4 py-3 text-left font-semibold text-gray-600">Category</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Pool</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Stock</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Unit</th>
                                            <th className="px-4 py-3 text-right font-semibold text-gray-600">Cost/Unit</th>
                                            <th className="px-4 py-3 text-right font-semibold text-gray-600">Total Value</th>
                                            <th className="px-4 py-3 text-center font-semibold text-gray-600">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {ingredientList.sort((a,b) => (parseFloat(b.current_stock || 0) * parseFloat(b.cost_per_unit || 0)) - (parseFloat(a.current_stock || 0) * parseFloat(a.cost_per_unit || 0))).map(ing => {
                                            const stock = parseFloat(ing.current_stock || 0);
                                            const cost = parseFloat(ing.cost_per_unit || 0);
                                            const totalValue = stock * cost;
                                            const minStock = parseFloat(ing.min_stock || 0);
                                            return (
                                                <tr key={ing.id} className="hover:bg-gray-50 transition">
                                                    <td className="px-4 py-3 font-medium text-gray-900">{ing.name}</td>
                                                    <td className="px-4 py-3 text-gray-500">{ing.category?.name || '—'}</td>
                                                    <td className="px-4 py-3 text-center"><span className={`px-2 py-0.5 rounded text-xs font-medium ${ing.pool === 'resto' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>{ing.pool === 'resto' ? 'Restaurant' : 'Kitchen'}</span></td>
                                                    <td className="px-4 py-3 text-center font-mono">{stock.toFixed(3)}</td>
                                                    <td className="px-4 py-3 text-center text-gray-500">{ing.unit}</td>
                                                    <td className="px-4 py-3 text-right text-gray-600">₱{cost.toFixed(2)}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-green-700">₱{totalValue.toFixed(2)}</td>
                                                    <td className="px-4 py-3 text-center"><span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(stock, minStock)}`}>{getStatusText(stock, minStock)}</span></td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Add Ingredient Modal */}
                    <Modal isOpen={showAddIngredient} onClose={() => setShowAddIngredient(false)} title="Add Ingredient" subtitle="Create a new ingredient">
                        {formErrors.submit && (
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">
                                {formErrors.submit}
                            </div>
                        )}
                        
                        <Input 
                            label="Ingredient Name"
                            value={newIngredient.name}
                            onChange={e => setNewIngredient({...newIngredient, name: e.target.value})}
                            placeholder="e.g., Tomato, Chicken, Flour"
                            required
                            error={formErrors.name}
                        />
                        
                        <Select
                            label="Unit of Measurement"
                            value={newIngredient.unit}
                            onChange={e => setNewIngredient({...newIngredient, unit: e.target.value})}
                            options={unitOptions.map(u => ({ value: u, label: u }))}
                            required
                            error={formErrors.unit}
                        />
                        
                        <div className="mb-4">
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Category</label>
                            <div className="flex gap-2">
                                <select 
                                    className="flex-1 px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                    value={newIngredient.category_id} 
                                    onChange={e => setNewIngredient({...newIngredient, category_id: e.target.value})}
                                >
                                    <option value="">Select Category</option>
                                    {predefinedCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                </select>
                            </div>
                        </div>
                        
                        <Input 
                            label="Minimum Stock Alert"
                            type="number"
                            step="0.001"
                            value={newIngredient.min_stock}
                            onChange={e => setNewIngredient({...newIngredient, min_stock: parseFloat(e.target.value) || 0})}
                            placeholder="0"
                            error={formErrors.min_stock}
                        />
                        
                        <Input 
                            label="Cost Per Unit (₱)"
                            type="number"
                            step="0.01"
                            value={newIngredient.cost_per_unit}
                            onChange={e => setNewIngredient({...newIngredient, cost_per_unit: parseFloat(e.target.value) || 0})}
                            placeholder="0.00"
                            error={formErrors.cost_per_unit}
                        />
                        
                        <div className="flex gap-3 mt-6 pt-2">
                            <Button onClick={addIngredient} variant="primary" className="flex-1">
                                Add Ingredient
                            </Button>
                            <Button onClick={() => { setShowAddIngredient(false); setFormErrors({}); }} variant="secondary" className="flex-1">
                                Cancel
                            </Button>
                        </div>
                    </Modal>

                    {/* Edit Ingredient Modal */}
                    <Modal isOpen={showEditIngredient} onClose={() => setShowEditIngredient(false)} title="Edit Ingredient" subtitle="Update ingredient details">
                        {formErrors.submit && (
                            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm">
                                {formErrors.submit}
                            </div>
                        )}
                        
                        <Input 
                            label="Name"
                            value={editIngredientData.name}
                            onChange={e => setEditIngredientData({...editIngredientData, name: e.target.value})}
                            required
                        />
                        
                        <Select
                            label="Unit"
                            value={editIngredientData.unit}
                            onChange={e => setEditIngredientData({...editIngredientData, unit: e.target.value})}
                            options={unitOptions.map(u => ({ value: u, label: u }))}
                            required
                        />
                        
                        <Select
                            label="Category"
                            value={editIngredientData.category_id}
                            onChange={e => setEditIngredientData({...editIngredientData, category_id: e.target.value})}
                            options={[{ value: '', label: 'Select Category' }, ...predefinedCategories.map(cat => ({ value: cat, label: cat }))]}
                        />
                        
                        <Input 
                            label="Minimum Stock Alert"
                            type="number"
                            step="0.001"
                            value={editIngredientData.min_stock}
                            onChange={e => setEditIngredientData({...editIngredientData, min_stock: parseFloat(e.target.value) || 0})}
                        />
                        
                        <Select
                            label="Inventory Pool"
                            value={editIngredientData.pool}
                            onChange={e => setEditIngredientData({...editIngredientData, pool: e.target.value})}
                            options={[
                                { value: 'resto', label: '🏪 Restaurant Pool' },
                                { value: 'kitchen', label: '🍳 Kitchen Pool' }
                            ]}
                        />
                        
                        <div className="mb-4">
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Current Stock</label>
                            <div className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-base font-mono font-medium">
                                {parseFloat(editIngredientData.current_stock || 0).toFixed(3)} {editIngredientData.unit}
                            </div>
                            <p className="text-xs text-gray-500 mt-1">💡 Use bulk update to change stock levels</p>
                        </div>
                        
                        <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
                            <label className="block text-sm font-semibold text-blue-800 mb-1">Cost Per Unit (₱)</label>
                            <input 
                                type="number" 
                                step="0.01" 
                                className="w-full px-3 py-2.5 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-base"
                                value={editIngredientData.cost_per_unit} 
                                onChange={e => setEditIngredientData({...editIngredientData, cost_per_unit: parseFloat(e.target.value) || 0})}
                            />
                            <p className="text-xs text-blue-600 mt-1.5">📊 Updates current price. Historical prices are tracked in receipts.</p>
                        </div>
                        
                        <div className="flex gap-3 mt-6">
                            <Button onClick={updateIngredient} variant="primary" className="flex-1">
                                Save Changes
                            </Button>
                            <Button onClick={() => { setShowEditIngredient(false); setFormErrors({}); }} variant="secondary" className="flex-1">
                                Cancel
                            </Button>
                        </div>
                    </Modal>
                </div>
            </div>
            
            <style jsx>{`
                @keyframes slide-in {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                .animate-slide-in { animation: slide-in 0.3s ease-out; }
            `}</style>
        </AdminLayout>
    );
}
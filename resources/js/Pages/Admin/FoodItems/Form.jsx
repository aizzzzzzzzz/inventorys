// resources/js/Pages/Admin/FoodItems/Form.jsx

import React, { useState, useRef, useEffect } from 'react';
import {
    Save, X, Upload, Image as ImageIcon, Package, Plus, Trash2,
    Search, ChefHat, Loader2, ArrowRight, AlertTriangle, Info,
    TrendingUp, TrendingDown, Grid, List, Filter, ChevronDown,
    Layers, DollarSign, Box, Scale, Thermometer, Coffee, Eye,
    ChevronLeft, ChevronRight
} from 'lucide-react';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parsePortionAndNotes(rawNotes) {
    const text = String(rawNotes || '');
    const match = text.match(/^\[portion:(solo|whole|both)\]\s*/i);
    if (!match) return { portion: 'both', notes: text };
    return {
        portion: match[1].toLowerCase(),
        notes: text.replace(/^\[portion:(solo|whole|both)\]\s*/i, ''),
    };
}

function buildNotesWithPortion(notes, portion) {
    const p = ['solo', 'whole', 'both'].includes(portion) ? portion : 'both';
    const n = String(notes || '').trim();
    const prefix = `[portion:${p}]`;
    return n ? `${prefix} ${n}` : prefix;
}

const getImageUrl = (imagePath) => {
    if (!imagePath) return null;
    if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) return imagePath;
    return `/storage/${imagePath.replace(/^storage\//, '')}`;
};

// ─── Unit conversion ──────────────────────────────────────────────────────────

function normalizeUnit(u) {
    const s = String(u || '').toLowerCase().trim();
    const map = {
        gram: 'g', grams: 'g', gm: 'g', gms: 'g',
        kilogram: 'kg', kilograms: 'kg', kgs: 'kg',
        liter: 'l', litre: 'l', liters: 'l', litres: 'l', ltr: 'l',
        milliliter: 'ml', millilitre: 'ml', milliliters: 'ml', millilitres: 'ml',
        pcs: 'piece', pc: 'piece', pieces: 'piece',
        boxes: 'box', packs: 'pack',
    };
    return map[s] ?? s;
}

function getCompatibleUnits(stockUnit, piecesPerBox) {
    const su = normalizeUnit(stockUnit);
    if (['g',  'kg'].includes(su)) return [{ v: 'g',  label: 'g — gram' }, { v: 'kg', label: 'kg — kilogram' }];
    if (['ml', 'l' ].includes(su)) return [{ v: 'ml', label: 'ml — milliliter' }, { v: 'l', label: 'l — liter' }];
    if (['piece','box','pack'].includes(su)) {
        if (piecesPerBox > 0) {
            return [{ v: 'piece', label: 'piece' }, { v: 'box', label: 'box' }, { v: 'pack', label: 'pack' }];
        }
        return [{ v: su, label: su }];
    }
    return [
        { v: 'g', label: 'g' }, { v: 'kg', label: 'kg' },
        { v: 'ml', label: 'ml' }, { v: 'l', label: 'l' },
        { v: 'piece', label: 'piece' }, { v: 'box', label: 'box' }, { v: 'pack', label: 'pack' },
    ];
}

function calcConversion(qty, recipeUnit, stockUnit, piecesPerBox) {
    const from = normalizeUnit(recipeUnit);
    const to   = normalizeUnit(stockUnit);
    const q    = parseFloat(qty) || 0;

    if (!from || !to || q <= 0) return { ok: false, deducted: null, label: '', type: 'same' };

    let deducted = null;
    if (from === to)                                                          deducted = q;
    else if (from === 'g'  && to === 'kg')                                    deducted = q / 1000;
    else if (from === 'kg' && to === 'g')                                     deducted = q * 1000;
    else if (from === 'ml' && to === 'l')                                     deducted = q / 1000;
    else if (from === 'l'  && to === 'ml')                                    deducted = q * 1000;
    else if (from === 'piece' && (to === 'box' || to === 'pack') && piecesPerBox > 0)
        deducted = q / piecesPerBox;
    else if ((from === 'box' || from === 'pack') && to === 'piece' && piecesPerBox > 0)
        deducted = q * piecesPerBox;

    if (deducted === null) {
        const isCountFamily = ['piece','box','pack'].includes(from) && ['piece','box','pack'].includes(to);
        if (isCountFamily) {
            return { ok: false, deducted: null, label: `Set "pieces per box" on the ingredient to convert ${from} → ${to}`, type: 'error' };
        }
        return { ok: false, deducted: null, label: `Cannot convert ${from} → ${to} (incompatible units)`, type: 'error' };
    }

    const pretty = parseFloat(deducted.toFixed(6)).toString();
    const label  = from === to
        ? `Deducts ${pretty} ${to} per serving`
        : `${q} ${from} → deducts ${pretty} ${to} per serving`;

    return { ok: true, deducted, label, type: from === to ? 'same' : 'convert' };
}

// ─── Size / Temperature constants - ALL SIZES HAVE BOTH HOT AND ICED ──────────
const DRINK_SIZES = [
    { id: 1, name: 'Tall',   display: 'Tall (12oz)',  temps: ['hot', 'iced'] },
    { id: 2, name: 'Grande', display: 'Grande (16oz)', temps: ['hot', 'iced'] },
    { id: 3, name: 'Venti',  display: 'Venti (20oz)', temps: ['hot', 'iced'] },
];

const ALL_VARIANTS = DRINK_SIZES.flatMap(s =>
    s.temps.map(t => ({ size_id: s.id, size_name: s.name, display: s.display, temperature: t, label: `${s.name} ${t === 'hot' ? 'Hot' : 'Iced'}` }))
);

function emptyVariantPrices() {
    return ALL_VARIANTS.reduce((acc, v) => {
        acc[`${v.size_name}:${v.temperature}`] = '';
        return acc;
    }, {});
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function FoodItemForm({
    item = null,
    categories = [],
    ingredients: availableIngredients = [],
    sizes = [],
    onSave,
    onClose,
}) {
    // Pagination state for ingredients
    const [ingredientsPage, setIngredientsPage] = useState(1);
    const [ingredientsPerPage, setIngredientsPerPage] = useState(10); // 10, 20, 30, 50

    const [formData, setFormData] = useState({
        name:                item?.name || '',
        description:         item?.description || '',
        pricing_type:        item?.pricing_type || 'single',
        has_sizes:           item?.has_sizes ?? false,
        variant_prices: (() => {
            const base = emptyVariantPrices();
            if (item?.size_variants) {
                for (const sg of item.size_variants) {
                    for (const v of sg.variants) {
                        const key = `${sg.size_name}:${v.temperature}`;
                        if (key in base) base[key] = String(v.price);
                    }
                }
            }
            return base;
        })(),
        price:               item?.pricing_type === 'dual' ? (item?.price_solo || item?.price || '') : (item?.price || ''),
        price_solo:          item?.price_solo || '',
        price_whole:         item?.price_whole || '',
        category_id:         item?.category_id || '',
        is_available:        item?.is_available ?? true,
        is_featured:         item?.is_featured || false,
        image:               null,
        image_preview:       item?.image ? getImageUrl(item.image) : null,
        ingredients: (() => {
            const isDual = (item?.pricing_type ?? 'single') === 'dual';
            const rows = [];
            for (const ing of (item?.ingredients ?? [])) {
                const rawNotes   = ing?.pivot?.notes ?? ing?.notes ?? '';
                const dualMatch  = rawNotes.match(/^\[dual:([\d.]+):([\d.]+)\]\s*/);
                const stockUnit  = ing?.unit ?? '';
                const recipeUnit = ing?.pivot?.unit ?? stockUnit;
                const base = {
                    id:                ing.id,
                    name:              ing.name,
                    unit:              recipeUnit,
                    stock_unit:        stockUnit,
                    pieces_per_box:    ing?.pieces_per_box ?? null,
                    cost_per_unit:     ing?.cost_per_unit ?? 0,
                    current_stock:     ing?.current_stock ?? ing?.quantity ?? 0,
                    is_main:           Boolean(ing?.pivot?.is_main ?? ing?.is_main ?? false),
                };
                if (isDual && dualMatch) {
                    const cleanNotes = rawNotes.replace(/^\[dual:[\d.]+:[\d.]+\]\s*/i, '');
                    const soloQty = parseFloat(dualMatch[1]) || 0;
                    const wholeQty = parseFloat(dualMatch[2]) || 0;
                    rows.push({ ...base, quantity_required: soloQty,  notes: cleanNotes, portion: 'solo'  });
                    rows.push({ ...base, quantity_required: wholeQty, notes: cleanNotes, portion: 'whole' });
                    continue;
                }
                const sizesMatch = rawNotes.match(/^\[sizes:([\d.]+):([\d.]+):([\d.]+)\]\s*/);
                if (sizesMatch) {
                    const cleanNotes = rawNotes.replace(/^\[sizes:[\d.]+:[\d.]+:[\d.]+\]\s*/i, '');
                    rows.push({ ...base, quantity_required: parseFloat(sizesMatch[1]) || 0, notes: cleanNotes, portion: 'tall'   });
                    rows.push({ ...base, quantity_required: parseFloat(sizesMatch[2]) || 0, notes: cleanNotes, portion: 'grande' });
                    rows.push({ ...base, quantity_required: parseFloat(sizesMatch[3]) || 0, notes: cleanNotes, portion: 'venti'  });
                    continue;
                }

                const parsed     = parsePortionAndNotes(rawNotes);
                const baseWithQty = {
                    ...base,
                    quantity_required: ing?.pivot?.quantity_required ?? ing?.quantity_required ?? 0,
                    notes:             parsed.notes,
                    portion:           parsed.portion,
                };
                if (isDual && !['solo','whole'].includes(baseWithQty.portion)) {
                    rows.push({ ...baseWithQty, portion: 'solo'  });
                    rows.push({ ...baseWithQty, portion: 'whole' });
                } else {
                    rows.push(baseWithQty);
                }
            }
            return rows;
        })(),
    });

    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [stockFilter, setStockFilter] = useState('all');
    const [viewMode, setViewMode] = useState('list');
    const [selected, setSelected] = useState(null);
    const [addQty, setAddQty] = useState('');
    const [addQtySolo, setAddQtySolo] = useState('');
    const [addQtyWhole, setAddQtyWhole] = useState('');
    const [addQtyTall, setAddQtyTall] = useState('');
    const [addQtyGrande, setAddQtyGrande] = useState('');
    const [addQtyVenti, setAddQtyVenti] = useState('');
    const [addUnit, setAddUnit] = useState('');
    const [addNotes, setAddNotes] = useState('');
    const [showAllIngredients, setShowAllIngredients] = useState(false);
    const [errors, setErrors] = useState({});
    const [isLoading, setIsLoading] = useState(false);

    const searchInputRef = useRef(null);

    const isDualPricing = formData.pricing_type === 'dual';
    const isSizePricing = formData.has_sizes === true;

    const availableIngredientsList = availableIngredients || [];

    // Filter ingredients
    const filteredIngredients = availableIngredientsList.filter(ing => {
        if (formData.ingredients.some(i => i.id === ing.id)) return false;
        const matchesSearch = search === '' || ing.name.toLowerCase().includes(search.toLowerCase());
        const matchesCategory = categoryFilter === 'all' || ing.category === categoryFilter || (categoryFilter === 'Uncategorized' && !ing.category);
        const isLowStock = ing.quantity <= ing.min_stock && ing.quantity > 0;
        const isOutStock = ing.quantity <= 0;
        const matchesStock = stockFilter === 'all' ||
            (stockFilter === 'low' && isLowStock) ||
            (stockFilter === 'out' && isOutStock) ||
            (stockFilter === 'in' && !isLowStock && !isOutStock && ing.quantity > 0);
        return matchesSearch && matchesCategory && matchesStock;
    });

    // Pagination calculations
    const totalFilteredIngredients = filteredIngredients.length;
    const totalIngredientPages = Math.ceil(totalFilteredIngredients / ingredientsPerPage);
    const paginatedIngredients = filteredIngredients.slice(
        (ingredientsPage - 1) * ingredientsPerPage,
        ingredientsPage * ingredientsPerPage
    );

    // Reset to first page when filters change
    useEffect(() => {
        setIngredientsPage(1);
    }, [search, categoryFilter, stockFilter]);

    const totalRecipeCost = formData.ingredients.reduce(
        (sum, ing) => sum + (ing.cost_per_unit * ing.quantity_required), 0
    );
    const basePrice = formData.pricing_type === 'dual' ? Number(formData.price_solo || 0) : Number(formData.price || 0);
    const profitMargin = basePrice > 0 && totalRecipeCost > 0
        ? ((basePrice - totalRecipeCost) / basePrice) * 100 : 0;

    const addPreview = selected
        ? calcConversion(
            isSizePricing ? (addQtyGrande || addQtyTall || addQtyVenti)
            : isDualPricing ? (addQtySolo || addQtyWhole)
            : addQty,
            addUnit, selected.unit, selected.pieces_per_box ?? null)
        : null;

    const pickIngredient = ing => {
        setSelected(ing);
        setAddUnit(normalizeUnit(ing.unit) || ing.unit);
        setAddQty('');
        setAddQtySolo('');
        setAddQtyWhole('');
        setAddQtyTall('');
        setAddQtyGrande('');
        setAddQtyVenti('');
        setAddNotes('');
        setSearch('');
        setErrors({});
    };

    const handleAdd = () => {
        if (!selected) { setErrors({ ingredient: 'Select an ingredient first' }); return; }
        if (isSizePricing) {
            const tq = Number(addQtyTall), gq = Number(addQtyGrande), vq = Number(addQtyVenti);
            if (!addQtyTall || tq <= 0) { setErrors({ qty_tall: 'Enter Tall qty' }); return; }
            if (!addQtyGrande || gq <= 0) { setErrors({ qty_grande: 'Enter Grande qty' }); return; }
            if (!addQtyVenti || vq <= 0) { setErrors({ qty_venti: 'Enter Venti qty' }); return; }
            const ct = calcConversion(addQtyTall, addUnit, selected.unit, selected.pieces_per_box ?? null);
            const cg = calcConversion(addQtyGrande, addUnit, selected.unit, selected.pieces_per_box ?? null);
            const cv = calcConversion(addQtyVenti, addUnit, selected.unit, selected.pieces_per_box ?? null);
            if (!ct.ok) { setErrors({ unit: ct.label }); return; }
            if (!cg.ok) { setErrors({ unit: cg.label }); return; }
            if (!cv.ok) { setErrors({ unit: cv.label }); return; }
            const base = { 
                id: selected.id, name: selected.name, unit: addUnit,
                stock_unit: selected.unit, pieces_per_box: selected.pieces_per_box ?? null,
                notes: addNotes, cost_per_unit: selected.cost_per_unit, current_stock: selected.quantity, is_main: true 
            };
            setFormData(prev => ({ ...prev, ingredients: [...prev.ingredients,
                { ...base, quantity_required: tq, portion: 'tall' },
                { ...base, quantity_required: gq, portion: 'grande' },
                { ...base, quantity_required: vq, portion: 'venti' },
            ]}));
            setSelected(null); setAddQty(''); setAddQtySolo(''); setAddQtyWhole('');
            setAddQtyTall(''); setAddQtyGrande(''); setAddQtyVenti('');
            setAddUnit(''); setAddNotes(''); setErrors({});
            return;
        }
        if (isDualPricing) {
            const sq = Number(addQtySolo), wq = Number(addQtyWhole);
            if (!addQtySolo || sq <= 0) { setErrors({ qty_solo: 'Enter solo qty' }); return; }
            if (!addQtyWhole || wq <= 0) { setErrors({ qty_whole: 'Enter whole qty' }); return; }
            const cs = calcConversion(addQtySolo, addUnit, selected.unit, selected.pieces_per_box ?? null);
            const cw = calcConversion(addQtyWhole, addUnit, selected.unit, selected.pieces_per_box ?? null);
            if (!cs.ok) { setErrors({ unit: cs.label }); return; }
            if (!cw.ok) { setErrors({ unit: cw.label }); return; }
            const base = { 
                id: selected.id, name: selected.name, unit: addUnit,
                stock_unit: selected.unit, pieces_per_box: selected.pieces_per_box ?? null,
                notes: addNotes, cost_per_unit: selected.cost_per_unit, current_stock: selected.quantity, is_main: true 
            };
            setFormData(prev => ({ ...prev, ingredients: [...prev.ingredients,
                { ...base, quantity_required: sq, portion: 'solo' },
                { ...base, quantity_required: wq, portion: 'whole' },
            ]}));
        } else {
            if (!addQty || Number(addQty) <= 0) { setErrors({ qty: 'Enter a valid quantity' }); return; }
            const conv = calcConversion(addQty, addUnit, selected.unit, selected.pieces_per_box ?? null);
            if (!conv.ok) { setErrors({ unit: conv.label }); return; }
            setFormData(prev => ({
                ...prev,
                ingredients: [...prev.ingredients, {
                    id: selected.id, name: selected.name,
                    quantity_required: parseFloat(addQty),
                    unit: addUnit, stock_unit: selected.unit,
                    pieces_per_box: selected.pieces_per_box ?? null,
                    notes: addNotes, cost_per_unit: selected.cost_per_unit, current_stock: selected.quantity,
                    is_main: true,
                }],
            }));
        }
        setSelected(null); setAddQty(''); setAddQtySolo(''); setAddQtyWhole('');
        setAddQtyTall(''); setAddQtyGrande(''); setAddQtyVenti('');
        setAddUnit(''); setAddNotes(''); setErrors({});
    };

    const removeIngredient = i =>
        setFormData(prev => ({ ...prev, ingredients: prev.ingredients.filter((_, idx) => idx !== i) }));

    const updateIngQty = (i, v) => setFormData(prev => ({ ...prev, ingredients: prev.ingredients.map((ing, idx) => idx === i ? { ...ing, quantity_required: parseFloat(v) || 0 } : ing) }));
    const updateIngUnit = (i, v) => setFormData(prev => ({ ...prev, ingredients: prev.ingredients.map((ing, idx) => idx === i ? { ...ing, unit: v } : ing) }));
    const updateIngMain = (i, value) => setFormData(prev => ({ ...prev, ingredients: prev.ingredients.map((ing, idx) => idx === i ? { ...ing, is_main: value } : ing) }));

    const visibleIngredientRows = formData.ingredients
        .map((ing, idx) => ({ ing, idx }))
        .filter(({ ing }) => showAllIngredients || Boolean(ing.is_main));

    const handleSubmit = async e => {
        e.preventDefault();
        if (!formData.name.trim()) { setErrors({ name: 'Item name is required' }); return; }
        if (isSizePricing) {
            const hasAnyPrice = ALL_VARIANTS.some(v => Number(formData.variant_prices[`${v.size_name}:${v.temperature}`]) > 0);
            if (!hasAnyPrice) { setErrors({ price: 'Enter at least one size price' }); return; }
        } else if (formData.pricing_type === 'dual') {
            if (!formData.price_solo || Number(formData.price_solo) <= 0) { setErrors({ price_solo: 'Valid solo price is required' }); return; }
            if (!formData.price_whole || Number(formData.price_whole) <= 0) { setErrors({ price_whole: 'Valid whole price is required' }); return; }
        } else {
            if (!formData.price || Number(formData.price) <= 0) { setErrors({ price: 'Valid price is required' }); return; }
        }
        if (!formData.category_id) { setErrors({ category: 'Please select a category' }); return; }
        setIsLoading(true);
        const data = new FormData();
        data.append('name', formData.name.trim());
        data.append('description', formData.description || '');
        data.append('pricing_type', formData.pricing_type);
        if (formData.pricing_type === 'dual') {
            data.append('price', formData.price_solo);
            data.append('price_solo', formData.price_solo);
            data.append('price_whole', formData.price_whole);
        } else {
            data.append('price', formData.price);
        }
        data.append('category_id', formData.category_id);
        data.append('is_available', formData.is_available ? '1' : '0');
        data.append('is_featured', formData.is_featured ? '1' : '0');
        data.append('has_sizes', isSizePricing ? '1' : '0');
        if (isSizePricing) {
            const variantPayload = ALL_VARIANTS
                .filter(v => Number(formData.variant_prices[`${v.size_name}:${v.temperature}`]) > 0)
                .map(v => ({
                    size_name: v.size_name,
                    size_id: v.size_id,
                    temperature: v.temperature,
                    price: Number(formData.variant_prices[`${v.size_name}:${v.temperature}`]),
                }));
            data.append('size_variants', JSON.stringify(variantPayload));
        }
        if (formData.image) data.append('image', formData.image);
        const ingredientsPayload = (() => {
            const hasSizes = formData.ingredients.some(i => ['tall', 'grande', 'venti'].includes(i.portion));
            const hasDual = !hasSizes && formData.ingredients.some(i => i.portion === 'solo' || i.portion === 'whole');

            if (hasSizes) {
                const merged = {};
                for (const ing of formData.ingredients) {
                    if (!merged[ing.id]) merged[ing.id] = { id: ing.id, unit: ing.unit, notes: ing.notes || '', tall: 0, grande: 0, venti: 0, is_main: false };
                    if (ing.portion === 'tall') merged[ing.id].tall = ing.quantity_required;
                    if (ing.portion === 'grande') merged[ing.id].grande = ing.quantity_required;
                    if (ing.portion === 'venti') merged[ing.id].venti = ing.quantity_required;
                    merged[ing.id].is_main = merged[ing.id].is_main || Boolean(ing.is_main);
                }
                return Object.values(merged).map(m => ({
                    id: m.id,
                    quantity_required: m.tall,
                    unit: m.unit,
                    notes: `[sizes:${m.tall}:${m.grande}:${m.venti}] ${m.notes}`.trim(),
                    is_main: Boolean(m.is_main),
                }));
            }

            if (!hasDual) {
                return formData.ingredients.map(ing => ({
                    id: ing.id, quantity_required: ing.quantity_required,
                    unit: ing.unit, notes: ing.notes || '',
                    is_main: Boolean(ing.is_main),
                }));
            }
            const merged = {};
            for (const ing of formData.ingredients) {
                if (!merged[ing.id]) merged[ing.id] = { id: ing.id, unit: ing.unit, notes: ing.notes || '', solo_qty: 0, whole_qty: 0, is_main: false };
                if (ing.portion === 'solo') merged[ing.id].solo_qty = ing.quantity_required;
                else if (ing.portion === 'whole') merged[ing.id].whole_qty = ing.quantity_required;
                merged[ing.id].is_main = merged[ing.id].is_main || Boolean(ing.is_main);
            }
            return Object.values(merged).map(m => ({
                id: m.id,
                quantity_required: m.solo_qty,
                unit: m.unit,
                notes: `[dual:${m.solo_qty}:${m.whole_qty}] ${m.notes}`.trim(),
                is_main: Boolean(m.is_main),
            }));
        })();
        data.append('ingredients', JSON.stringify(ingredientsPayload));
        await onSave(data);
        setIsLoading(false);
    };

    const isDual = formData.pricing_type === 'dual';

    // Get stock status badge
    const getStockStatus = (ingredient) => {
        const isLow = ingredient.quantity <= ingredient.min_stock && ingredient.quantity > 0;
        const isOut = ingredient.quantity <= 0;
        if (isOut) return { label: 'Out of Stock', color: 'bg-red-100 text-red-700', icon: '🔴' };
        if (isLow) return { label: 'Low Stock', color: 'bg-amber-100 text-amber-700', icon: '🟡' };
        return { label: 'In Stock', color: 'bg-emerald-100 text-emerald-700', icon: '🟢' };
    };

    // Pagination component for ingredients
    const IngredientPagination = () => {
        if (totalIngredientPages <= 1) return null;
        
        const pageNumbers = [];
        const maxVisible = 5;
        let startPage = Math.max(1, ingredientsPage - Math.floor(maxVisible / 2));
        let endPage = Math.min(totalIngredientPages, startPage + maxVisible - 1);
        
        if (endPage - startPage + 1 < maxVisible) {
            startPage = Math.max(1, endPage - maxVisible + 1);
        }
        
        for (let i = startPage; i <= endPage; i++) {
            pageNumbers.push(i);
        }
        
        return (
            <div className="flex items-center justify-between mt-3 pt-2 border-t border-gray-100">
                <div className="text-xs text-gray-500">
                    Showing {(ingredientsPage - 1) * ingredientsPerPage + 1} to {Math.min(ingredientsPage * ingredientsPerPage, totalFilteredIngredients)} of {totalFilteredIngredients}
                </div>
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => setIngredientsPage(1)}
                        disabled={ingredientsPage === 1}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded disabled:opacity-40"
                    >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <ChevronLeft className="h-3.5 w-3.5 -ml-2" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setIngredientsPage(p => p - 1)}
                        disabled={ingredientsPage === 1}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded disabled:opacity-40"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    
                    {pageNumbers.map(page => (
                        <button
                            key={page}
                            type="button"
                            onClick={() => setIngredientsPage(page)}
                            className={`px-2 py-0.5 text-xs rounded ${
                                ingredientsPage === page
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-gray-600 hover:bg-gray-100'
                            }`}
                        >
                            {page}
                        </button>
                    ))}
                    
                    <button
                        type="button"
                        onClick={() => setIngredientsPage(p => p + 1)}
                        disabled={ingredientsPage === totalIngredientPages}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded disabled:opacity-40"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setIngredientsPage(totalIngredientPages)}
                        disabled={ingredientsPage === totalIngredientPages}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded disabled:opacity-40"
                    >
                        <ChevronRight className="h-3.5 w-3.5" />
                        <ChevronRight className="h-3.5 w-3.5 -ml-2" />
                    </button>
                    
                    <select
                        value={ingredientsPerPage}
                        onChange={e => {
                            setIngredientsPerPage(Number(e.target.value));
                            setIngredientsPage(1);
                        }}
                        className="ml-2 px-2 py-0.5 text-xs border border-gray-200 rounded bg-white"
                    >
                        <option value={10}>10 / page</option>
                        <option value={20}>20 / page</option>
                        <option value={30}>30 / page</option>
                        <option value={50}>50 / page</option>
                    </select>
                </div>
            </div>
        );
    };

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-3 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl my-2">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white rounded-t-2xl">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-md">
                            {item
                                ? <Package className="h-5 w-5 text-white" />
                                : <Plus className="h-5 w-5 text-white" />}
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-gray-900">
                                {item ? 'Edit Menu Item' : 'Create New Menu Item'}
                            </h2>
                            <p className="text-xs text-gray-500">Fill in the details below to {item ? 'update' : 'add'} a menu item</p>
                        </div>
                    </div>
                    <button onClick={onClose}
                        className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors">
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="px-6 py-4 space-y-5 max-h-[70vh] overflow-y-auto">

                        {/* Basic Information Section */}
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center">
                                <div className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center mr-2">
                                    <Info className="h-3.5 w-3.5 text-blue-600" />
                                </div>
                                Basic Information
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1">Item Name *</label>
                                    <input type="text" value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className={`w-full px-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition ${errors.name ? 'border-red-400' : 'border-gray-200'}`}
                                        placeholder="e.g., Grilled Salmon" />
                                    {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name}</p>}
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1">Category *</label>
                                    <select value={formData.category_id}
                                        onChange={e => setFormData({ ...formData, category_id: e.target.value })}
                                        className={`w-full px-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition ${errors.category ? 'border-red-400' : 'border-gray-200'}`}>
                                        <option value="">Select category</option>
                                        {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                                    </select>
                                    {errors.category && <p className="mt-1 text-xs text-red-500">{errors.category}</p>}
                                </div>
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
                                    <textarea rows="2" value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition resize-none"
                                        placeholder="Optional description..." />
                                </div>
                            </div>
                        </div>

                        {/* Pricing Section */}
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                            <h3 className="text-sm font-semibold text-gray-900 mb-4 flex items-center">
                                <div className="w-6 h-6 rounded-lg bg-emerald-100 flex items-center justify-center mr-2">
                                    <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                                </div>
                                Pricing & Options
                            </h3>
                            
                            <div className="flex gap-4 mb-4">
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="radio"
                                        name="pricing_type"
                                        value="single"
                                        checked={formData.pricing_type === 'single' && !formData.has_sizes}
                                        onChange={e => {
                                            setFormData(prev => ({
                                                ...prev,
                                                has_sizes: false,
                                                pricing_type: 'single',
                                            }));
                                        }}
                                        className="h-4 w-4 text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Single Price</span>
                                </label>
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="radio"
                                        name="pricing_type"
                                        value="dual"
                                        checked={formData.pricing_type === 'dual' && !formData.has_sizes}
                                        onChange={e => {
                                            setFormData(prev => ({
                                                ...prev,
                                                has_sizes: false,
                                                pricing_type: 'dual',
                                            }));
                                        }}
                                        className="h-4 w-4 text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Solo/Whole (Dual Price)</span>
                                </label>
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="radio"
                                        name="pricing_type"
                                        value="sizes"
                                        checked={formData.has_sizes}
                                        onChange={e => {
                                            setFormData(prev => ({
                                                ...prev,
                                                has_sizes: true,
                                                pricing_type: 'single',
                                            }));
                                        }}
                                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Size Variants (Drinks)</span>
                                </label>
                            </div>

                            {formData.has_sizes ? (
                                <div className="rounded-lg border border-indigo-200 bg-indigo-50/30 overflow-hidden">
                                    <div className="grid grid-cols-4 bg-indigo-100 border-b border-indigo-200 px-3 py-2">
                                        <div className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">Size</div>
                                        <div className="text-xs font-semibold text-red-500 text-center">🔥 Hot</div>
                                        <div className="text-xs font-semibold text-blue-500 text-center">🧊 Iced</div>
                                        <div />
                                    </div>
                                    {DRINK_SIZES.map((size, si) => (
                                        <div key={size.id} className={`grid grid-cols-4 items-center gap-2 px-3 py-2 ${si < DRINK_SIZES.length - 1 ? 'border-b border-indigo-100' : ''}`}>
                                            <span className="text-sm font-medium text-gray-700">{size.display}</span>
                                            {['hot', 'iced'].map(temp => {
                                                const key = `${size.name}:${temp}`;
                                                return (
                                                    <div key={temp} className="relative">
                                                        <div className="relative">
                                                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 text-xs">₱</span>
                                                            <input
                                                                type="number" step="0.01" min="0"
                                                                value={formData.variant_prices[key] || ''}
                                                                onChange={e => setFormData(prev => ({
                                                                    ...prev,
                                                                    variant_prices: { ...prev.variant_prices, [key]: e.target.value }
                                                                }))}
                                                                className="w-full pl-6 pr-2 py-1.5 text-sm border border-indigo-200 rounded-lg bg-white focus:ring-2 focus:ring-indigo-400 outline-none"
                                                                placeholder="0.00"
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                            <div />
                                        </div>
                                    ))}
                                    {errors.price && <p className="px-3 pb-2 text-xs text-red-500">{errors.price}</p>}
                                </div>
                            ) : formData.pricing_type === 'dual' ? (
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="relative">
                                        <label className="block text-xs font-medium text-gray-600 mb-1">Solo Price *</label>
                                        <span className="absolute left-3 top-[34px] text-gray-400 text-sm">₱</span>
                                        <input type="number" step="0.01" min="0" value={formData.price_solo}
                                            onChange={e => setFormData({ ...formData, price_solo: e.target.value })}
                                            className={`w-full pl-7 pr-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition ${errors.price_solo ? 'border-red-400' : 'border-gray-200'}`}
                                            placeholder="0.00" />
                                        {errors.price_solo && <p className="mt-1 text-xs text-red-500">{errors.price_solo}</p>}
                                    </div>
                                    <div className="relative">
                                        <label className="block text-xs font-medium text-gray-600 mb-1">Whole Price *</label>
                                        <span className="absolute left-3 top-[34px] text-gray-400 text-sm">₱</span>
                                        <input type="number" step="0.01" min="0" value={formData.price_whole}
                                            onChange={e => setFormData({ ...formData, price_whole: e.target.value })}
                                            className={`w-full pl-7 pr-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition ${errors.price_whole ? 'border-red-400' : 'border-gray-200'}`}
                                            placeholder="0.00" />
                                        {errors.price_whole && <p className="mt-1 text-xs text-red-500">{errors.price_whole}</p>}
                                    </div>
                                </div>
                            ) : (
                                <div className="relative max-w-xs">
                                    <label className="block text-xs font-medium text-gray-600 mb-1">Price *</label>
                                    <span className="absolute left-3 top-[34px] text-gray-400 text-sm">₱</span>
                                    <input type="number" step="0.01" min="0" value={formData.price}
                                        onChange={e => setFormData({ ...formData, price: e.target.value })}
                                        className={`w-full pl-7 pr-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none transition ${errors.price ? 'border-red-400' : 'border-gray-200'}`}
                                        placeholder="0.00" />
                                    {errors.price && <p className="mt-1 text-xs text-red-500">{errors.price}</p>}
                                </div>
                            )}

                            <div className="flex items-center gap-6 mt-4 pt-3 border-t border-gray-200">
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formData.is_available}
                                        onChange={e => setFormData({ ...formData, is_available: e.target.checked })}
                                        className="h-4 w-4 text-emerald-600 focus:ring-emerald-500 border-gray-300 rounded"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Available for sale</span>
                                </label>
                                <label className="flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={formData.is_featured}
                                        onChange={e => setFormData({ ...formData, is_featured: e.target.checked })}
                                        className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-gray-300 rounded"
                                    />
                                    <span className="ml-2 text-sm text-gray-700">Featured item</span>
                                </label>
                            </div>
                        </div>

                        {/* Image Upload Section */}
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                            <h3 className="text-sm font-semibold text-gray-900 mb-3 flex items-center">
                                <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center mr-2">
                                    <ImageIcon className="h-3.5 w-3.5 text-purple-600" />
                                </div>
                                Item Image
                            </h3>
                            <div className="flex items-start gap-4">
                                <div className="flex-shrink-0">
                                    {formData.image_preview ? (
                                        <div className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-gray-200 bg-white shadow-sm">
                                            <img src={formData.image_preview} alt="Preview" className="w-full h-full object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => setFormData({ ...formData, image: null, image_preview: null })}
                                                className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 transition-colors"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="w-20 h-20 bg-gray-100 rounded-xl border-2 border-dashed border-gray-300 flex items-center justify-center">
                                            <ImageIcon className="h-8 w-8 text-gray-400" />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <input type="file" id="item-image" accept="image/*" className="hidden"
                                        onChange={e => {
                                            const file = e.target.files[0];
                                            if (!file) return;
                                            if (file.size > 2 * 1024 * 1024) { alert('Image must be under 2MB'); return; }
                                            setFormData({ ...formData, image: file, image_preview: URL.createObjectURL(file) });
                                        }} />
                                    <label htmlFor="item-image"
                                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                                        <Upload className="h-4 w-4 text-gray-400" />
                                        {formData.image_preview ? 'Change Image' : 'Upload Image'}
                                    </label>
                                    <p className="text-xs text-gray-400 mt-2">PNG, JPG up to 2MB</p>
                                </div>
                            </div>
                        </div>

                        {/* Recipe Ingredients Section - WITH PAGINATION */}
                        <div className="rounded-xl border border-gray-200 overflow-hidden shadow-sm">

                            {/* Section header */}
                            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-200">
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-amber-100 flex items-center justify-center">
                                        <ChefHat className="h-3.5 w-3.5 text-amber-600" />
                                    </div>
                                    <span className="text-sm font-semibold text-gray-900">Recipe Ingredients</span>
                                    <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">
                                        {formData.ingredients.length} selected
                                    </span>
                                </div>
                                <div className="flex items-center gap-3">
                                    {formData.ingredients.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowAllIngredients(prev => !prev)}
                                            className="text-xs px-3 py-1 rounded-lg border transition-colors bg-white hover:bg-gray-50"
                                        >
                                            {showAllIngredients ? 'Show Main Only' : 'Show All'}
                                        </button>
                                    )}
                                    <div className="flex items-center gap-1 bg-white rounded-lg border px-2 py-1">
                                        <span className="text-xs text-gray-500">Cost:</span>
                                        <strong className="text-sm text-emerald-600">₱{totalRecipeCost.toFixed(2)}</strong>
                                    </div>
                                    <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium ${profitMargin >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                                        {profitMargin >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                                        {profitMargin.toFixed(1)}% margin
                                    </div>
                                </div>
                            </div>

                            {/* Ingredient Browser Header */}
                            <div className="bg-white border-b border-gray-100 px-4 py-3">
                                <div className="flex flex-col md:flex-row gap-3">
                                    {/* Search Input */}
                                    <div className="flex-1 relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                                        <input
                                            ref={searchInputRef}
                                            type="text"
                                            value={search}
                                            onChange={e => setSearch(e.target.value)}
                                            placeholder="Search ingredients by name..."
                                            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
                                        />
                                    </div>

                                    {/* Category Filter */}
                                    <div className="relative min-w-[160px]">
                                        <select
                                            value={categoryFilter}
                                            onChange={e => setCategoryFilter(e.target.value)}
                                            className="appearance-none pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none bg-white cursor-pointer"
                                        >
                                            <option value="all">All Categories</option>
                                            <option value="dry">Dry Goods</option>
                                            <option value="wet">Wet Goods</option>
                                            <option value="produce">Produce</option>
                                            <option value="dairy">Dairy</option>
                                        </select>
                                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                                    </div>

                                    {/* Stock Status Filter */}
                                    <div className="relative min-w-[160px]">
                                        <select
                                            value={stockFilter}
                                            onChange={e => setStockFilter(e.target.value)}
                                            className="appearance-none pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none bg-white cursor-pointer"
                                        >
                                            <option value="all">All Stock Status</option>
                                            <option value="in">In Stock</option>
                                            <option value="low">Low Stock</option>
                                            <option value="out">Out of Stock</option>
                                        </select>
                                        <Box className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" />
                                    </div>

                                    {/* View Toggle */}
                                    <div className="flex bg-gray-100 rounded-lg p-0.5">
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('list')}
                                            className={`p-1.5 rounded-md transition-colors ${viewMode === 'list' ? 'bg-white shadow-sm text-emerald-600' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            <List className="h-4 w-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setViewMode('grid')}
                                            className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-white shadow-sm text-emerald-600' : 'text-gray-500 hover:text-gray-700'}`}
                                        >
                                            <Grid className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>

                                {/* Info hint */}
                                <div className="mt-3 flex items-center gap-1.5 px-2 py-1.5 bg-blue-50 rounded-lg text-xs text-blue-600">
                                    <Info className="w-3 h-3 text-blue-400" />
                                    <span>Pick the unit you measure in for the recipe. The system auto-converts to stock unit.</span>
                                </div>
                            </div>

                            {/* Ingredients List - WITH PAGINATION */}
                            <div className="bg-white">
                                <div className="p-3">
                                    <div className="flex items-center justify-between mb-2 px-2">
                                        <span className="text-xs font-medium text-gray-500">
                                            {totalFilteredIngredients} ingredient{totalFilteredIngredients !== 1 ? 's' : ''} available
                                        </span>
                                    </div>
                                    <div className="max-h-64 overflow-y-auto space-y-1">
                                        {paginatedIngredients.length === 0 ? (
                                            <div className="text-center py-8">
                                                <Package className="h-10 w-10 mx-auto text-gray-300 mb-2" />
                                                <p className="text-sm text-gray-500">
                                                    {availableIngredientsList.length === 0 
                                                        ? 'No ingredients available. Go to Inventory to add ingredients first.'
                                                        : 'No ingredients match your filters. Try adjusting your search.'}
                                                </p>
                                            </div>
                                        ) : (
                                            paginatedIngredients.map(ing => {
                                                const status = getStockStatus(ing);
                                                return (
                                                    <button
                                                        key={ing.id}
                                                        type="button"
                                                        onClick={() => pickIngredient(ing)}
                                                        className="w-full text-left p-3 rounded-lg hover:bg-emerald-50 transition-all duration-150 border border-transparent hover:border-emerald-200 group"
                                                    >
                                                        <div className="flex items-center justify-between">
                                                            <div className="flex-1">
                                                                <div className="flex items-center gap-2 mb-1">
                                                                    <span className="font-medium text-gray-900">{ing.name}</span>
                                                                    <span className={`text-xs px-2 py-0.5 rounded-full ${status.color}`}>
                                                                        {status.icon} {status.label}
                                                                    </span>
                                                                </div>
                                                                <div className="flex items-center gap-3 text-xs text-gray-500">
                                                                    <span className="flex items-center gap-1">
                                                                        <Scale className="h-3 w-3" />
                                                                        Unit: {ing.unit}
                                                                    </span>
                                                                    <span className="flex items-center gap-1">
                                                                        <Package className="h-3 w-3" />
                                                                        Stock: {ing.quantity} {ing.unit}
                                                                    </span>
                                                                    <span className="flex items-center gap-1">
                                                                        <DollarSign className="h-3 w-3" />
                                                                        ₱{ing.cost_per_unit}/{ing.unit}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <Plus className="h-5 w-5 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                        </div>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                    
                                    {/* Pagination Controls */}
                                    <IngredientPagination />
                                </div>
                            </div>

                            {/* Quantity Input Area (shown when ingredient selected) */}
                            {selected && (
                                <div className="p-4 bg-gradient-to-r from-amber-50 to-emerald-50 border-t border-gray-100">
                                    <div className="flex items-center justify-between mb-3">
                                        <div>
                                            <span className="text-sm font-semibold text-gray-900">Add to Recipe</span>
                                            <p className="text-xs text-gray-500">Configure quantity for <strong>{selected.name}</strong></p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setSelected(null)}
                                            className="text-xs text-gray-400 hover:text-gray-600"
                                        >
                                            Cancel
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap gap-3 items-end">
                                        {isSizePricing ? (
                                            <>
                                                <div className="flex-1 min-w-[100px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Tall (12oz)</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQtyTall}
                                                        onChange={e => { setAddQtyTall(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="flex-1 min-w-[100px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Grande (16oz)</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQtyGrande}
                                                        onChange={e => { setAddQtyGrande(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="flex-1 min-w-[100px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Venti (20oz)</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQtyVenti}
                                                        onChange={e => { setAddQtyVenti(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="w-32">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Unit</label>
                                                    <select value={addUnit}
                                                        onChange={e => { setAddUnit(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-indigo-400 outline-none">
                                                        {getCompatibleUnits(selected.unit, selected.pieces_per_box).map(o => (
                                                            <option key={o.v} value={o.v}>{o.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <button type="button" onClick={handleAdd}
                                                    className="px-5 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700 transition-colors shadow-sm">
                                                    Add All Sizes
                                                </button>
                                            </>
                                        ) : isDualPricing ? (
                                            <>
                                                <div className="flex-1 min-w-[120px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Solo Quantity</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQtySolo}
                                                        onChange={e => { setAddQtySolo(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="flex-1 min-w-[120px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Whole Quantity</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQtyWhole}
                                                        onChange={e => { setAddQtyWhole(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="w-32">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Unit</label>
                                                    <select value={addUnit}
                                                        onChange={e => { setAddUnit(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-400 outline-none">
                                                        {getCompatibleUnits(selected.unit, selected.pieces_per_box).map(o => (
                                                            <option key={o.v} value={o.v}>{o.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="flex-1 min-w-[150px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                                                    <input type="text" value={addNotes}
                                                        onChange={e => setAddNotes(e.target.value)}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-400 outline-none"
                                                        placeholder="Optional" />
                                                </div>
                                                <button type="button" onClick={handleAdd}
                                                    className="px-5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm">
                                                    Add Both
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <div className="w-32">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Quantity</label>
                                                    <input type="number" step="0.001" min="0.001" value={addQty}
                                                        onChange={e => { setAddQty(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-400 outline-none"
                                                        placeholder="0.00" />
                                                </div>
                                                <div className="w-32">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Unit</label>
                                                    <select value={addUnit}
                                                        onChange={e => { setAddUnit(e.target.value); setErrors({}); }}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-emerald-400 outline-none">
                                                        {getCompatibleUnits(selected.unit, selected.pieces_per_box).map(o => (
                                                            <option key={o.v} value={o.v}>{o.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="flex-1 min-w-[150px]">
                                                    <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                                                    <input type="text" value={addNotes}
                                                        onChange={e => setAddNotes(e.target.value)}
                                                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-400 outline-none"
                                                        placeholder="Optional" />
                                                </div>
                                                <button type="button" onClick={handleAdd}
                                                    className="px-5 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm">
                                                    Add Ingredient
                                                </button>
                                            </>
                                        )}
                                    </div>

                                    {/* Conversion preview */}
                                    {addPreview && addPreview.label && (
                                        <div className={`mt-3 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs ${
                                            addPreview.type === 'error' ? 'bg-red-50 text-red-600 border border-red-100' :
                                            addPreview.type === 'convert' ? 'bg-blue-50 text-blue-600 border border-blue-100' :
                                            'bg-gray-50 text-gray-500 border border-gray-100'
                                        }`}>
                                            {addPreview.type === 'error'
                                                ? <AlertTriangle className="w-3 h-3" />
                                                : <ArrowRight className="w-3 h-3" />}
                                            {addPreview.label}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Selected Ingredients List */}
                            <div className="max-h-48 overflow-y-auto border-t border-gray-100">
                                {visibleIngredientRows.length === 0 ? (
                                    <div className="text-center py-8">
                                        <ChefHat className="h-10 w-10 mx-auto text-gray-300 mb-2" />
                                        <p className="text-sm text-gray-500">
                                            {formData.ingredients.length === 0 
                                                ? 'No ingredients added yet. Click on an ingredient above to add it to your recipe.'
                                                : 'No main ingredients selected. Click "Show All" to see all ingredients.'}
                                        </p>
                                    </div>
                                ) : (
                                    visibleIngredientRows.map(({ ing, idx }) => {
                                        const stockUnit = ing.stock_unit ?? ing.unit;
                                        const conv = calcConversion(ing.quantity_required, ing.unit, stockUnit, ing.pieces_per_box);
                                        return (
                                            <div key={idx} className="px-4 py-2 hover:bg-gray-50 border-b border-gray-100 transition-colors">
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="text-sm font-medium text-gray-900">{ing.name}</span>
                                                            {ing.portion === 'solo' && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-blue-100 text-blue-600">SOLO</span>}
                                                            {ing.portion === 'whole' && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-purple-100 text-purple-600">WHOLE</span>}
                                                            {ing.portion === 'tall' && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-indigo-100 text-indigo-600">TALL</span>}
                                                            {ing.portion === 'grande' && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-violet-100 text-violet-600">GRANDE</span>}
                                                            {ing.portion === 'venti' && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-purple-100 text-purple-700">VENTI</span>}
                                                            {Boolean(ing.is_main) && <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-700">MAIN</span>}
                                                        </div>
                                                        <p className="text-[11px] text-gray-400 mt-0.5">
                                                            stored as <strong className="text-gray-500">{stockUnit}</strong>
                                                            {' · '}stock: {ing.current_stock ?? '—'} {stockUnit}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 flex-shrink-0">
                                                        <input type="number" step="0.001" min="0.001" value={ing.quantity_required}
                                                            onChange={e => updateIngQty(idx, e.target.value)}
                                                            className="w-16 px-2 py-1 text-sm text-center border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none" />
                                                        <select value={ing.unit}
                                                            onChange={e => updateIngUnit(idx, e.target.value)}
                                                            className="px-2 py-1 text-sm border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-emerald-500 outline-none">
                                                            {getCompatibleUnits(stockUnit, ing.pieces_per_box).map(o => (
                                                                <option key={o.v} value={o.v}>{o.v}</option>
                                                            ))}
                                                        </select>
                                                        <label className="flex items-center gap-1 text-[11px] text-gray-600 border border-gray-200 rounded-lg px-2 py-1 bg-white">
                                                            <input
                                                                type="checkbox"
                                                                checked={Boolean(ing.is_main)}
                                                                onChange={(e) => updateIngMain(idx, e.target.checked)}
                                                            />
                                                            Main
                                                        </label>
                                                        <button type="button" onClick={() => removeIngredient(idx)}
                                                            className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </div>
                                                {conv.label && conv.label !== `Deducts ${ing.quantity_required} ${stockUnit} per serving` && (
                                                    <div className={`mt-1.5 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] ${
                                                        conv.type === 'error' ? 'bg-red-50 text-red-500' :
                                                        conv.type === 'convert' ? 'bg-blue-50 text-blue-600' :
                                                        'bg-gray-100 text-gray-500'
                                                    }`}>
                                                        <ArrowRight className="w-3 h-3" />
                                                        {conv.label}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Footer actions */}
                    <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50 rounded-b-2xl">
                        <button type="button" onClick={onClose}
                            className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 transition-colors">
                            Cancel
                        </button>
                        <button type="submit" disabled={isLoading}
                            className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-sm font-semibold rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-md">
                            {isLoading
                                ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
                                : <><Save className="h-4 w-4" /> {item ? 'Update Item' : 'Create Item'}</>}
                        </button>
                    </div>
                </form>

            </div>
        </div>
    );
}
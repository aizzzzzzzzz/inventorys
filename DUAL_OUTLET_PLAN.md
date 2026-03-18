# Dual Outlet POS Implementation Plan

## Overview
Implement a dual-outlet POS system with:
- **Resto (Clean Kitchen)**: Order monitoring screen (no kitchen ticket printing)
- **Dirty Kitchen**: Kitchen ticket/display system (existing)
- One shared cashier taking unified orders

## Current System Analysis

### What Already Works:
1. ✅ Single shared cashier
2. ✅ Categories with `is_kitchen_category` flag
3. ✅ Menu items with `menu_visibility` ('both', 'resto', 'kitchen')
4. ✅ Inventory pools: 'resto' and 'kitchen'
5. ✅ Automatic routing of kitchen items to kitchen display
6. ✅ Unified receipt generation
7. ✅ Outlet-scoped inventory deduction

### What Needs to Be Built:

## Implementation Plan

### Phase 1: Resto Order Monitor Screen
1. Create new route: `/resto/orders` or `/resto/monitor`
2. Create RestoOrderController
3. Create RestoOrderMonitor.jsx page
4. Display only non-kitchen (resto) orders
5. Auto-refresh for new orders

### Phase 2: Visual Outlet Grouping in POS
1. Modify POS.jsx to show outlet badges on categories/items
2. Group menu by outlet (Resto vs Kitchen sections)
3. Color-code items by outlet

### Phase 3: Order Routing Enhancement
1. Add `outlet` field to SaleItems for tracking
2. Create separate polling endpoint for Resto orders
3. Send Resto notifications to Resto monitor
4. Keep Kitchen orders going to Kitchen display

## Technical Details

### Database Changes (if needed):
- Add `outlet` column to `sale_items` table (optional, for tracking)
- Current: Uses `is_kitchen_category` and `menu_visibility`

### New Files to Create:
1. `app/Http/Controllers/Admin/RestoOrderController.php`
2. `resources/js/Pages/Admin/RestoOrderMonitor.jsx`

### Routes to Add:
```
GET /resto/orders - Resto order monitor
GET /resto/order-updates - Polling for new resto orders
POST /resto/orders/{id}/complete - Mark resto order complete
```

### Modified Files:
1. `resources/js/Pages/Admin/POS.jsx` - Add outlet grouping/filtering
2. `routes/web.php` - Add new routes
3. `app/Http/Controllers/Admin/PosController.php` - Add resto order methods

## Execution Steps

### Step 1: Create RestoOrderController
- Handle index (show monitor)
- Handle order-updates (polling)
- Handle complete (mark as done)

### Step 2: Create RestoOrderMonitor.jsx
- Similar to Kitchen.jsx but for Resto
- Shows only resto items
- Auto-refresh
- Mark complete functionality

### Step 3: Update POS.jsx
- Add outlet filter (All/Resto/Kitchen)
- Visual badges on categories
- Show outlet grouping in menu

### Step 4: Add Routes
- Register new routes in web.php

### Step 5: Test
- Test order creation with mixed items
- Verify routing to correct displays
- Verify inventory deduction per outlet


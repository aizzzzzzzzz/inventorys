<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CashSession;
use App\Models\Sale;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class CashSessionController extends Controller
{
    /** GET /cashier/cash-session/current — return the open session for this user, if any */
    public function current(Request $request)
    {
        $session = CashSession::where('user_id', auth()->id())
            ->where('status', 'open')
            ->latest()
            ->first();

        return response()->json([
            'success' => true,
            'session' => $session,
        ]);
    }

    /** POST /cashier/cash-session/open — start a new shift with opening float */
    public function open(Request $request)
    {
        $request->validate([
            'opening_float' => 'required|numeric|min:0',
        ]);

        // Close any stale open sessions for this user
        CashSession::where('user_id', auth()->id())
            ->where('status', 'open')
            ->update(['status' => 'closed', 'closed_at' => now()]);

        $session = CashSession::create([
            'user_id'        => auth()->id(),
            'opening_float'  => $request->opening_float,
            'expected_cash'  => $request->opening_float, // no sales yet
            'opened_at'      => now(),
            'status'         => 'open',
        ]);

        return response()->json([
            'success' => true,
            'session' => $session,
            'message' => 'Shift started.',
        ]);
    }

    /** POST /cashier/cash-session/close — cashier submits drawer count */
    public function close(Request $request)
    {
        $request->validate([
            'actual_cash' => 'required|numeric|min:0',
        ]);

        $session = CashSession::where('user_id', auth()->id())
            ->where('status', 'open')
            ->latest()
            ->firstOrFail();

        // Recalculate expected from actual completed cash sales
        $cashSales = Sale::where('user_id', auth()->id())
            ->where('status', 'completed')
            ->whereHas('paymentMethod', fn($q) => $q->where('name', 'Cash'))
            ->where('created_at', '>=', $session->opened_at)
            ->sum('total_amount');

        $expected = (float) $session->opening_float + (float) $cashSales;
        $actual   = (float) $request->actual_cash;
        $discrepancy = $actual - $expected;

        $session->update([
            'expected_cash' => $expected,
            'actual_cash'   => $actual,
            'discrepancy'   => $discrepancy,
        ]);

        // Only block if short (negative) — any shortage requires manager override
        // Overage of any amount is fine (extra cash is never a problem)
        $canLogout = $discrepancy >= 0;

        return response()->json([
            'success'      => true,
            'session'      => $session->fresh(),
            'can_logout'   => $canLogout,
            'discrepancy'  => $discrepancy,
            'expected'     => $expected,
            'actual'       => $actual,
            'message'      => $canLogout
                ? 'Drawer balanced. You may log out.'
                : ($discrepancy < 0
                    ? 'Drawer is SHORT by ₱' . number_format(abs($discrepancy), 2) . '. Manager approval required.'
                    : 'Drawer is OVER by ₱' . number_format($discrepancy, 2) . '. Manager approval required.'),
        ]);
    }

    /** POST /cashier/cash-session/override — manager enters password to force-close */
    public function override(Request $request)
    {
        $request->validate([
            'manager_password' => 'required|string',
            'override_reason'  => 'nullable|string|max:500',
        ]);

        // Find a manager/admin to verify password against
        $manager = User::whereIn('role', ['admin', 'manager'])
            ->where('is_active', true)
            ->get()
            ->first(fn($u) => Hash::check($request->manager_password, $u->password));

        if (!$manager) {
            return response()->json([
                'success' => false,
                'error'   => 'Incorrect manager password.',
            ], 422);
        }

        $session = CashSession::where('user_id', auth()->id())
            ->where('status', 'open')
            ->latest()
            ->firstOrFail();

        $session->update([
            'status'          => 'override',
            'override_by'     => $manager->id,
            'override_reason' => $request->override_reason ?? 'Manager override',
            'closed_at'       => now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Override approved by ' . $manager->name . '. You may log out.',
        ]);
    }
}
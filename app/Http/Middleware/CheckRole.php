<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class CheckRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = Auth::user();
        
        if (!$user) {
            return redirect()->route('login');
        }

        if (! $user->is_active) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login')
                ->withErrors([
                    'email' => 'Your account is deactivated. Contact an administrator to reactivate it.',
                ]);
        }
        
        
        // Check if user has any of the required roles
        foreach ($roles as $role) {
            if ($user->hasRole($role)) {
                return $next($request);
            }
        }
        
        // If no role matches, redirect based on user role
        return match($user->role) {
            'admin', 'manager'  => redirect()->route('admin.dashboard'),
            'kitchen'           => redirect('/admin/kitchen'),
            'kitchen_resto'     => redirect('/admin/kitchen'),
            'cashier'           => redirect('/cashier/dashboard'),
            'resto'             => redirect('/cashier/dashboard'),
            default             => redirect('/menu'),
        };
    }
}
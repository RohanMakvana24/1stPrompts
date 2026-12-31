<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends Controller
{
    /**
     * Return the API status and database connectivity.
     */
    public function __invoke()
    {
        try {
            DB::connection()->getPdo();
            DB::select('select 1');

            return response()->json([
                'success' => true,
                'message' => '1stPrompts API is running',
                'database' => 'connected',
            ]);
        } catch (Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => '1stPrompts API is running',
                'database' => 'disconnected',
            ], 503);
        }
    }
}

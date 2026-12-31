<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ListActivityLogsRequest;
use App\Http\Resources\ActivityLogResource;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Spatie\Activitylog\Models\Activity;

class ActivityLogController extends Controller
{
    public function index(ListActivityLogsRequest $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Activity::class);

        $filters = $request->validated();
        $query = Activity::query()->with(['causer', 'subject']);

        if (($search = trim((string) ($filters['search'] ?? ''))) !== '') {
            $like = '%'.addcslashes($search, '%_\\').'%';

            $query->where(function ($builder) use ($like) {
                $builder->where('description', 'like', $like)
                    ->orWhere('event', 'like', $like)
                    ->orWhere('properties', 'like', $like)
                    ->orWhereHasMorph('causer', [User::class], function ($causerQuery) use ($like) {
                        $causerQuery->withTrashed()->where(function ($match) use ($like) {
                            $match->where('name', 'like', $like)->orWhere('email', 'like', $like);
                        });
                    });
            });
        }

        if (! empty($filters['log_name'])) {
            $query->where('log_name', $filters['log_name']);
        }

        if (! empty($filters['event'])) {
            $query->where('event', $filters['event']);
        }

        if (! empty($filters['from'])) {
            $query->where('created_at', '>=', Carbon::parse($filters['from'])->startOfDay());
        }

        if (! empty($filters['to'])) {
            $query->where('created_at', '<=', Carbon::parse($filters['to'])->endOfDay());
        }

        $direction = strtolower((string) ($filters['direction'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';
        $perPage = (int) ($filters['per_page'] ?? 15);

        $logs = $query
            ->orderBy('created_at', $direction)
            ->orderBy('id', $direction)
            ->paginate($perPage)
            ->withQueryString();

        return ActivityLogResource::collection($logs)->additional([
            'success' => true,
            'filters' => [
                'log_names' => Activity::query()
                    ->whereNotNull('log_name')
                    ->distinct()
                    ->orderBy('log_name')
                    ->pluck('log_name')
                    ->values()
                    ->all(),
                'events' => Activity::query()
                    ->whereNotNull('event')
                    ->distinct()
                    ->orderBy('event')
                    ->pluck('event')
                    ->values()
                    ->all(),
            ],
        ]);
    }
}

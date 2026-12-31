<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class ImportCustomers extends Command
{
    protected $signature = 'customers:import {file : Trusted JSON export outside the web root} {--apply}';

    protected $description = 'Check or import confirmed Supabase customers without overwriting existing accounts';

    public function handle(): int
    {
        $rows = json_decode(file_get_contents($this->argument('file')), true, 512, JSON_THROW_ON_ERROR);
        Validator::make(['rows' => $rows], [
            'rows' => ['required', 'array', 'list'],
            'rows.*.id' => 'required|uuid|distinct:ignore_case',
            'rows.*.email' => 'required|email|max:255|distinct:ignore_case',
            'rows.*.email_confirmed_at' => 'required|date|before_or_equal:now',
            'rows.*.name' => 'required|string|max:255',
            'rows.*.plan' => 'required|in:free,pro',
            'rows.*.is_active' => 'required|boolean',
        ])->validate();
        $count = DB::transaction(function () use ($rows) {
            $count = 0;
            foreach ($rows as $row) {
                $email = Str::lower($row['email']);
                $id = Str::lower($row['id']);
                $found = User::withTrashed()->where('email', $email)->orWhere(fn ($q) => $q->where('external_auth_provider', 'supabase')->where('external_auth_id', $id))->get();
                if ($found->isNotEmpty()) {
                    $user = $found->first();
                    if ($found->count() === 1 && ! $user->trashed() && $user->email === $email && $user->external_auth_provider === 'supabase' && $user->external_auth_id === $id) {
                        continue;
                    }
                    throw new \RuntimeException('Identity conflict. Review the export before retrying.');
                }
                $count++;
                if (! $this->option('apply')) {
                    continue;
                }
                $user = User::create(['email' => $email, 'name' => $row['name'], 'plan' => $row['plan'], 'password' => Str::random(64), 'password_configured' => false, 'is_active' => $row['is_active'], 'external_auth_provider' => 'supabase', 'external_auth_id' => $id]);
                $user->assignRole('User');
                $user->markEmailAsVerified();
            }

            return $count;
        });
        $this->info(($this->option('apply') ? 'Imported ' : 'Eligible customers: ').$count);

        return self::SUCCESS;
    }
}

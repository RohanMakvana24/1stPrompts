<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Canonical Roles
    |--------------------------------------------------------------------------
    |
    | These roles are seeded idempotently and are treated as system roles.
    | They are never deleted through the admin panel.
    |
    */

    'roles' => [
        'super_admin' => 'Super Admin',
        'admin' => 'Admin',
        'editor' => 'Editor',
        'user' => 'User',
    ],

    'system_roles' => [
        'Super Admin',
        'Admin',
        'Editor',
        'User',
    ],

    'protected_roles' => [
        'Super Admin',
        'User',
    ],

    'super_admin_role' => 'Super Admin',
    'customer_role' => 'User',
    'admin_access_permission' => 'admin.access',

    /*
    |--------------------------------------------------------------------------
    | Permission Groups
    |--------------------------------------------------------------------------
    |
    | Each group maps to a module in the admin panel. The order here is the
    | order shown in the permission matrix.
    |
    */

    'permission_groups' => [
        'Access' => [
            'admin.access' => 'Access the admin panel',
            'dashboard.view' => 'View the admin dashboard',
        ],
        'Customers' => [
            'users.view' => 'View customers',
            'users.create' => 'Create customers',
            'users.update' => 'Update customers',
            'users.delete' => 'Delete customers',
        ],
        'Administrators' => [
            'admins.view' => 'View administrators',
            'admins.create' => 'Create administrators',
            'admins.update' => 'Update administrators',
            'admins.delete' => 'Delete administrators',
        ],
        'Roles & Permissions' => [
            'roles.view' => 'View roles',
            'roles.create' => 'Create roles',
            'roles.update' => 'Update roles',
            'roles.delete' => 'Delete roles',
            'permissions.manage' => 'Manage permissions',
        ],
        'Categories' => [
            'categories.view' => 'View categories',
            'categories.create' => 'Create categories',
            'categories.update' => 'Update categories',
            'categories.delete' => 'Delete categories',
        ],
        'Prompts' => [
            'prompts.view' => 'View prompts',
            'prompts.create' => 'Create prompts',
            'prompts.update' => 'Update prompts',
            'prompts.delete' => 'Delete prompts',
            'prompts.publish' => 'Publish prompts',
        ],
        'Tags' => [
            'tags.view' => 'View tags',
            'tags.create' => 'Create tags',
            'tags.update' => 'Update tags',
            'tags.delete' => 'Delete tags',
        ],
        'Media' => [
            'media.view' => 'View media',
            'media.upload' => 'Upload media',
            'media.delete' => 'Delete media',
        ],
        'Monetization' => [
            'subscriptions.manage' => 'Manage subscriptions',
            'transactions.view' => 'View transactions',
        ],
        'System' => [
            'reports.view' => 'View reports',
            'settings.manage' => 'Manage settings',
            'activity-logs.view' => 'View activity logs',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Default Role Permissions
    |--------------------------------------------------------------------------
    |
    | Super Admin always receives every permission. The User (customer) role
    | intentionally receives none.
    |
    */

    'role_permissions' => [
        'Admin' => [
            'admin.access',
            'dashboard.view',
            'users.view',
            'users.create',
            'users.update',
            'users.delete',
            'categories.view',
            'categories.create',
            'categories.update',
            'categories.delete',
            'prompts.view',
            'prompts.create',
            'prompts.update',
            'prompts.delete',
            'prompts.publish',
            'tags.view',
            'tags.create',
            'tags.update',
            'tags.delete',
            'media.view',
            'media.upload',
            'media.delete',
            'reports.view',
            'activity-logs.view',
        ],
        'Editor' => [
            'admin.access',
            'dashboard.view',
            'categories.view',
            'categories.create',
            'categories.update',
            'categories.delete',
            'prompts.view',
            'prompts.create',
            'prompts.update',
            'prompts.delete',
            'prompts.publish',
            'tags.view',
            'tags.create',
            'tags.update',
            'tags.delete',
            'media.view',
            'media.upload',
            'media.delete',
        ],
        'User' => [],
    ],
];

<?php

namespace App\Enums;

enum PromptType: string
{
    case Standard = 'standard';
    case Customizable = 'customizable';

    /**
     * @return list<string>
     */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }

    public function label(): string
    {
        return match ($this) {
            self::Standard => 'Standard',
            self::Customizable => 'Customizable',
        };
    }
}

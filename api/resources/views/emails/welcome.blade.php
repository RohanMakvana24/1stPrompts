@extends('emails.layout')

@section('title', 'Welcome to 1stPrompt')

@section('content')
    @php
        $brandBlue = config('mail.brand.blue', '#0038FF');
        $exploreUrl = rtrim((string) config('app.frontend_url', ''), '/').'/explore';
    @endphp
    <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#09090B;">Welcome to 1stPrompt!</h1>
    <p style="margin:0 0 12px 0;">Hi {{ $user->name }},</p>
    <p style="margin:0 0 20px 0;">Your email address is verified. Your account is ready. Explore curated AI prompts built for small businesses and start creating social media creatives.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
        <tr>
            <td align="center" bgcolor="{{ $brandBlue }}" style="border-radius:999px;">
                <a href="{{ $exploreUrl }}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">Explore Prompts</a>
            </td>
        </tr>
    </table>
    <p style="margin:0 0 8px 0;font-size:12px;color:#71717A;">If the button does not work, copy and open this link in your browser:</p>
    <p style="margin:0;font-size:12px;line-height:1.5;word-break:break-all;">
        <a href="{{ $exploreUrl }}" style="color:{{ $brandBlue }};">{{ $exploreUrl }}</a>
    </p>
@endsection

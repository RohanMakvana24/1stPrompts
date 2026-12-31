@extends('emails.layout')

@section('title', 'Reset your password — 1stPrompt')

@section('content')
    @php $brandBlue = config('mail.brand.blue', '#0038FF'); @endphp
    <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#09090B;">Reset your password</h1>
    <p style="margin:0 0 12px 0;">Hi {{ $user->name }},</p>
    <p style="margin:0 0 20px 0;">We received a request to reset your 1stPrompt password. Click the button below to choose a new password.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
        <tr>
            <td align="center" bgcolor="{{ $brandBlue }}" style="border-radius:999px;">
                <a href="{{ $url }}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">Reset My Password</a>
            </td>
        </tr>
    </table>
    <p style="margin:0 0 12px 0;font-size:13px;color:#52525B;">This link expires in {{ $expiresInMinutes }} minutes and can be used only once.</p>
    <p style="margin:0 0 8px 0;font-size:12px;color:#71717A;">If the button does not work, copy and open this link in your browser:</p>
    <p style="margin:0 0 20px 0;font-size:12px;line-height:1.5;word-break:break-all;">
        <a href="{{ $url }}" style="color:{{ $brandBlue }};">{{ $url }}</a>
    </p>
    <p style="margin:0;font-size:12px;color:#71717A;">If you did not request a password reset, you can ignore this email. Your password will not change.</p>
@endsection

@extends('emails.layout')

@section('title', 'Your password was changed — 1stPrompt')

@section('content')
    <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#09090B;">Your password was changed</h1>
    <p style="margin:0 0 12px 0;">Hi {{ $user->name }},</p>
    <p style="margin:0 0 20px 0;">The password for your 1stPrompt account was changed successfully. For your security, other active sessions were signed out.</p>
    <p style="margin:0;font-size:12px;color:#71717A;">If you did not make this change, reset your password immediately and contact support.</p>
@endsection

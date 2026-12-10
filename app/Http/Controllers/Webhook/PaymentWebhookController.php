<?php

namespace App\Http\Controllers\Webhook;

use App\Http\Controllers\Controller;
use App\Services\Payment\PaymentGatewayManager;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentWebhookController extends Controller
{
    public function lemonSqueezy(Request $request, PaymentGatewayManager $payments): JsonResponse
    {
        $rawBody = $request->getContent();
        $signature = $request->header('X-Signature');

        $result = $payments->handleLemonSqueezyWebhook($rawBody, $signature);

        return response()->json([
            'ok' => $result['ok'],
            'message' => $result['message'],
        ], $result['status']);
    }

    public function midtrans(Request $request, PaymentGatewayManager $payments): JsonResponse
    {
        $result = $payments->handleMidtransWebhook($request->all());

        return response()->json([
            'ok' => $result['ok'],
            'message' => $result['message'],
        ], $result['status']);
    }
}

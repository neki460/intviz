from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import DEFAULT_EXPONENT, MAX_PRIME, MIN_PRIME, OFFERED_PRIMES, generate

MAX_MESSAGE = 16


class KeysSerializer(serializers.Serializer):
    p = serializers.IntegerField(min_value=MIN_PRIME, max_value=MAX_PRIME, default=61)
    q = serializers.IntegerField(min_value=MIN_PRIME, max_value=MAX_PRIME, default=53)
    e = serializers.IntegerField(min_value=3, max_value=10**6, required=False, allow_null=True)
    message = serializers.CharField(
        max_length=MAX_MESSAGE, allow_blank=True, trim_whitespace=False, default="МИРЭА"
    )


class PrimesView(APIView):
    def get(self, request):
        return Response(
            {
                "primes": OFFERED_PRIMES,
                "default": {"p": 61, "q": 53, "e": DEFAULT_EXPONENT, "message": "МИРЭА"},
                "max_message": MAX_MESSAGE,
            }
        )


class KeysView(APIView):
    def post(self, request):
        serializer = KeysSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(generate(data["p"], data["q"], data.get("e"), data["message"]))

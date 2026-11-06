from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import SIZE, compress


class CompressSerializer(serializers.Serializer):
    image = serializers.CharField(max_length=4 * 1024 * 1024)
    k = serializers.IntegerField(min_value=1, max_value=SIZE, default=8)


class CompressView(APIView):
    def post(self, request):
        serializer = CompressSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(compress(data["image"], data["k"]))

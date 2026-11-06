from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.fields import matrix_field

from .services import KERNELS, POSTPROCESS_MODES, apply, samples

WEIGHT_LIMIT = 100.0


class ConvolutionSerializer(serializers.Serializer):
    image = serializers.CharField()
    kernel = matrix_field(3, WEIGHT_LIMIT)
    divisor = serializers.FloatField(min_value=-1000, max_value=1000, default=1)
    postprocess = serializers.ChoiceField(choices=POSTPROCESS_MODES, default="clip")


class PresetsView(APIView):
    def get(self, request):
        return Response({"kernels": KERNELS, "samples": samples()})


class ApplyView(APIView):
    def post(self, request):
        serializer = ConvolutionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        return Response(apply(data["image"], data["kernel"], data["divisor"], data["postprocess"]))

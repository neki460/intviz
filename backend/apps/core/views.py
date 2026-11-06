from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .formulas import parse_formula

ALLOWED_VARIABLE_SETS = {"xy": ("x", "y"), "n": ("n",), "x": ("x",)}


class HealthView(APIView):
    def get(self, request):
        return Response({"status": "ok"})


class FormulaSerializer(serializers.Serializer):
    expression = serializers.CharField(max_length=200, trim_whitespace=False, allow_blank=True)
    variables = serializers.ChoiceField(choices=sorted(ALLOWED_VARIABLE_SETS), default="xy")


class FormulaParseView(APIView):
    def post(self, request):
        serializer = FormulaSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        variables = ALLOWED_VARIABLE_SETS[serializer.validated_data["variables"]]
        parsed = parse_formula(serializer.validated_data["expression"], variables)
        return Response(parsed.as_dict())

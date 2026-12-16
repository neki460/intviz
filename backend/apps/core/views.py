import numpy as np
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


class SequenceSerializer(serializers.Serializer):
    expression = serializers.CharField(max_length=100)
    count = serializers.IntegerField(min_value=10, max_value=200)


class SequenceView(APIView):
    def post(self, request):
        serializer = SequenceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        parsed = parse_formula(data["expression"], ("n",))
        indices = np.arange(1, data["count"] + 1)
        terms = parsed.function()(indices)
        values = [float(term) if np.isfinite(term) else None for term in terms]
        return Response({"latex": parsed.latex, "values": values})

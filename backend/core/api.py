from rest_framework.exceptions import PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import BasePermission
from rest_framework.views import exception_handler


class Pages(PageNumberPagination):
    page_size_query_param = "limit"
    max_page_size = 100


def errors(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        response.data = {"errors": response.data}
    return response


def require(condition):
    if not condition:
        raise PermissionDenied()


class GlobalAccess(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and view.permission in request.user.rights

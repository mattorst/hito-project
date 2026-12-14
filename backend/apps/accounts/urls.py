from django.urls import path

from .views import RegisterView, CurrentUserProfileView, PrivacyAcceptanceView

urlpatterns = [
    path("privacy/acceptance/", PrivacyAcceptanceView.as_view(), name="privacy-acceptance"),
    path("register/", RegisterView.as_view(), name="register"),
    path("profile/", CurrentUserProfileView.as_view(), name="current-user-profile"),
]

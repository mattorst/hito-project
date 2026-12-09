
from django import forms
from django.contrib.auth.forms import AuthenticationForm


class StaffLoginForm(AuthenticationForm):
    def confirm_login_allowed(self, user):
        super().confirm_login_allowed(user)

        if not user.is_staff:
            raise forms.ValidationError(
                "No tienes autorización para acceder al panel.",
                code="not_staff",
            )


from django.contrib.auth import get_user_model
from django.contrib.auth.forms import UserCreationForm


class RangerRegistrationForm(UserCreationForm):
    email = forms.EmailField(label="Correo electrónico", max_length=254)
    invitation = forms.CharField(label="Código de invitación", max_length=128, widget=forms.PasswordInput)

    class Meta(UserCreationForm.Meta):
        model = get_user_model()
        fields = ("username", "email", "invitation")

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if get_user_model().objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("No se puede utilizar ese correo.")
        return email

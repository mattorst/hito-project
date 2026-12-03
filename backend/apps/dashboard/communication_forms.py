
from django import forms


class PublicMessageForm(forms.Form):
    message = forms.CharField(
        label="Mensaje para el excursionista",
        min_length=5,
        max_length=1000,
        strip=True,
        widget=forms.Textarea(
            attrs={
                "rows": 4,
                "maxlength": 1000,
                "placeholder": (
                    "Escribe una actualización destinada "
                    "al excursionista..."
                ),
            }
        ),
    )

    def clean_message(self):
        message = self.cleaned_data["message"].strip()

        if len(message) < 5:
            raise forms.ValidationError(
                "El mensaje debe contener al menos "
                "cinco caracteres."
            )

        return message

import { Modal, ScrollView, Text, TouchableOpacity, View, StyleSheet, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Versión de revisión interna. Actualizar junto con Django antes de publicar.
export const PRIVACY_POLICY_VERSION = "2026-12-14-v1";

const SECTIONS = [
  ["1. Responsable del tratamiento", "La identidad, domicilio y correo de contacto del responsable del tratamiento de Hito deben incorporarse antes de la publicación de esta política."],
  ["2. Información personal", "Hito trata los datos de cuenta, como el nombre de usuario y correo electrónico, así como la información asociada a las excursiones: ubicación, recorridos, checkpoints, historial, reportes de incidentes, fotografías y solicitudes de asistencia. Las contraseñas se almacenan mediante mecanismos de hash en el servidor."],
  ["3. Finalidades del tratamiento", "La información se utiliza para gestionar cuentas, registrar excursiones, mantener la trazabilidad de los recorridos, comunicar incidentes y facilitar la atención de solicitudes de asistencia. Las bases jurídicas aplicables a cada finalidad deberán quedar identificadas en la versión publicada de esta política."],
  ["4. Ubicación y permisos", "Las funciones de seguimiento, validación de checkpoints y asistencia pueden utilizar la ubicación del dispositivo. Puedes administrar los permisos desde los ajustes del sistema operativo. Restringirlos puede limitar las funciones que requieren información de ubicación."],
  ["5. Funcionamiento sin conexión", "Determinados registros se conservan en el dispositivo y se sincronizan cuando se recupera la conectividad. Una solicitud SOS pendiente de envío no implica que haya sido recibida. Hito no sustituye los canales oficiales de emergencia."],
  ["6. Acceso y comunicación de datos", "El personal autorizado puede consultar la información necesaria para gestionar recorridos, incidentes y solicitudes de asistencia. Los proveedores de infraestructura, destinatarios adicionales y posibles transferencias internacionales deberán identificarse antes de publicar esta política."],
  ["7. Conservación y seguridad", "Hito utiliza mecanismos de autenticación y controles de acceso para proteger la información. Ningún sistema ofrece seguridad absoluta. Los plazos de conservación, criterios de eliminación y tratamiento de copias de respaldo deberán establecerse antes de la publicación."],
  ["8. Derechos sobre tus datos", "La Ley N.º 19.628, modificada por la Ley N.º 21.719, contempla los derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo en los casos aplicables. El canal de contacto para ejercer estos derechos debe establecerse antes de la publicación."],
  ["9. Confirmación y actualizaciones", "Al confirmar la lectura se registra en el servidor la fecha y la versión del documento. Esta confirmación no constituye una autorización general para cualquier tratamiento de datos. Las modificaciones de la política se identificarán mediante una nueva versión."],
] as const;

export function PrivacyPolicy({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <SafeAreaView style={s.root} edges={["top", "bottom", "left", "right"]}>
        <StatusBar barStyle="light-content" backgroundColor="#0B0C0D" />
        <View style={s.header}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cerrar política de privacidad" onPress={onClose} style={s.closeButton}>
            <Text style={s.close}>Listo</Text>
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <Text accessibilityRole="header" style={s.title}>Política de privacidad</Text>
          <Text style={s.date}>Revisión del 14 de diciembre de 2026</Text>
          <Text style={s.intro}>Esta política describe cómo Hito trata tu información personal al utilizar sus servicios y cómo puedes ejercer tus derechos.</Text>
          <Text style={s.notice}>Documento en revisión. Pendiente de completar los datos legales del responsable y las condiciones de tratamiento antes de su publicación.</Text>
          {SECTIONS.map(([title, body]) => (
            <View key={title} style={s.section}>
              <Text accessibilityRole="header" style={s.heading}>{title}</Text>
              <Text style={s.copy}>{body}</Text>
            </View>
          ))}
          <Text style={s.footer}>Versión {PRIVACY_POLICY_VERSION}</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0B0C0D" },
  header: { minHeight: 52, paddingHorizontal: 16, alignItems: "flex-end", justifyContent: "center" },
  closeButton: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  close: { color: "#F5F5F7", fontSize: 17, fontWeight: "600" },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40, width: "100%", maxWidth: 680, alignSelf: "center" },
  title: { color: "#F5F5F7", fontSize: 32, fontWeight: "700", letterSpacing: -0.8, lineHeight: 38 },
  date: { color: "#8E8E93", fontSize: 13, marginTop: 10, lineHeight: 19 },
  intro: { color: "#D1D1D6", fontSize: 16, lineHeight: 25, marginTop: 22, marginBottom: 14 },
  notice: { color: "#A1A1AA", fontSize: 13, lineHeight: 20, marginBottom: 24 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#38383A", paddingTop: 22, paddingBottom: 24, gap: 10 },
  heading: { color: "#F5F5F7", fontSize: 18, fontWeight: "600", lineHeight: 25, letterSpacing: -0.2 },
  copy: { color: "#C7C7CC", fontSize: 15, lineHeight: 24 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#38383A", paddingTop: 20, color: "#8E8E93", fontSize: 12, lineHeight: 18 },
});

import React from "react";
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  StatusBar
} from "react-native";

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function OnboardingModal({ visible, onClose }: Props) {
  // Ekran görüntüsündeki renklere benzer statik renkler
  const backgroundColor = "#F1EBE3"; // Açık bej arkaplan
  const textColor = "#1A1A1A";
  const textSecondaryColor = "#555555";

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
    >
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={[styles.container, { backgroundColor }]}>
        <View style={styles.imageContainer}>
          <Image 
            source={require("../../../assets/onboarding/Gemini_Generated_Image_ag2dvuag2dvuag2d.png")} 
            style={styles.image} 
            resizeMode="cover" 
          />
        </View>
        
        <View style={styles.contentContainer}>
          <Text style={[styles.title, { color: textColor }]}>
            Planlı çalışmayı{"\n"}alışkanlığa dönüştür.
          </Text>
          <Text style={[styles.description, { color: textSecondaryColor }]}>
            Görevlerini uygulamadan gir, masandaki Vzbel ekranıyla anında senkronize et ve gün boyu odağında kal.
          </Text>

          <View style={styles.buttonContainer}>
            <TouchableOpacity 
              style={[styles.primaryButton, { backgroundColor: "#151515" }]} 
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={styles.primaryButtonText}>Kayıt Ol</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.secondaryButton, { borderColor: "#D5D0C6" }]} 
              onPress={onClose}
              activeOpacity={0.8}
            >
              <Text style={[styles.secondaryButtonText, { color: textColor }]}>Giriş Yap</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.termsText}>
            Devam ederek <Text style={styles.linkText}>Kullanım Koşulları</Text> ve <Text style={styles.linkText}>Gizlilik Politikası</Text>'nı kabul edersin.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  imageContainer: {
    flex: 0.55,
    width: "100%",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  contentContainer: {
    flex: 0.45,
    paddingHorizontal: 24,
    paddingTop: 10,
    justifyContent: "flex-end",
    paddingBottom: 50,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 16,
    lineHeight: 34,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 32,
  },
  buttonContainer: {
    gap: 12,
    marginBottom: 24,
  },
  primaryButton: {
    height: 56,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  secondaryButton: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: "bold",
  },
  termsText: {
    fontSize: 12,
    color: "#888",
    textAlign: "center",
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  linkText: {
    textDecorationLine: "underline",
    color: "#666",
  }
});

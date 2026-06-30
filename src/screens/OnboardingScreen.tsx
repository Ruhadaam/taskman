import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  StatusBar
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useTheme } from "../context/ThemeContext";
import AsyncStorage from "@react-native-async-storage/async-storage";

type RootStackParamList = {
  LoginScreen: undefined;
  RegisterScreen: undefined;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function OnboardingScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useTheme();

  const handleFinishOnboarding = async (screen: "LoginScreen" | "RegisterScreen") => {
    try {
      await AsyncStorage.setItem("hasSeenOnboarding", "true");
    } catch (e) {
      // ignore
    }
    navigation.navigate(screen);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      <View style={styles.imageContainer}>
        <Image 
          source={require("../../assets/onboarding/Gemini_Generated_Image_ag2dvuag2dvuag2d.png")} 
          style={styles.image} 
          resizeMode="cover"
        />
        {/* Fotoğrafın alt kısmının beyaza doğru solması için gradient */}
        <LinearGradient
          colors={["transparent", "rgba(255,255,255,0.7)", "#FFFFFF"]}
          locations={[0.5, 0.8, 1]}
          style={StyleSheet.absoluteFillObject}
        />
      </View>
      
      <View style={styles.contentContainer}>
        <Text style={[styles.title, { color: colors.text }]}>
          Planlı çalışmayı{"\n"}alışkanlığa dönüştür.
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          Görevlerini uygulamadan gir, masandaki Vzbel ekranıyla anında senkronize et ve gün boyu odağında kal.
        </Text>

        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.primaryButton, { backgroundColor: colors.primary }]} 
            onPress={() => handleFinishOnboarding("RegisterScreen")}
            activeOpacity={0.8}
          >
            <Text style={styles.primaryButtonText}>Kayıt Ol</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.secondaryButton, { borderColor: colors.primary }]} 
            onPress={() => handleFinishOnboarding("LoginScreen")}
            activeOpacity={0.8}
          >
            <Text style={[styles.secondaryButtonText, { color: colors.primary }]}>Giriş Yap</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF", // Arkaplan tamamen beyaz
  },
  imageContainer: {
    flex: 0.7,
    width: "100%",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  contentContainer: {
    flex: 0.4,
    paddingHorizontal: 24,
    paddingTop: 10,
    justifyContent: "flex-end",
    paddingBottom: 40,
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
    marginBottom: 40, 
  },
  buttonContainer: {
    gap: 12,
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
});

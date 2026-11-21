// Nunito, the storefront's font (--font-ink / --font-display), weights 500 to 900, loaded with
// expo-font. React Native picks a weight by family name, so each weight is its own family.
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { useFonts } from 'expo-font';

export type FontWeight = 500 | 600 | 700 | 800 | 900;

const FAMILY: Record<FontWeight, string> = {
  500: 'Nunito_500Medium',
  600: 'Nunito_600SemiBold',
  700: 'Nunito_700Bold',
  800: 'Nunito_800ExtraBold',
  900: 'Nunito_900Black',
};

/** The `fontFamily` for a weight (never combine it with `fontWeight`: Android would fake a bold). */
export function font(weight: FontWeight): { fontFamily: string } {
  return { fontFamily: FAMILY[weight] };
}

/** Loads the five weights; true once they can be drawn (or failed: the system font is used then). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [FAMILY[500]]: Nunito_500Medium,
    [FAMILY[600]]: Nunito_600SemiBold,
    [FAMILY[700]]: Nunito_700Bold,
    [FAMILY[800]]: Nunito_800ExtraBold,
    [FAMILY[900]]: Nunito_900Black,
  });
  return loaded || error !== null;
}

// Ported from bdh components/ink/icons.tsx at d0cd952 (the website's own stroke glyphs on a 24×24
// viewBox), drawn with react-native-svg: the same paths and stroke widths; `color` replaces
// `currentColor`. Lucide glyphs the website uses come from lucide-react-native instead.
import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

export type IconProps = { size?: number; color?: string; strokeWidth?: number; fill?: string };

function icon(paths: ReactNode, defaultStrokeWidth = 1.8) {
  return function Icon({ size = 20, color = colors.navy, strokeWidth = defaultStrokeWidth, fill = 'none' }: IconProps) {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={fill}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        {paths}
      </Svg>
    );
  };
}

export const TruckIcon = icon(
  <>
    <Path d="M3 6h11v10H3z" />
    <Path d="M14 9h4l3 3v4h-7" />
    <Circle cx="7" cy="17.5" r="1.8" />
    <Circle cx="17" cy="17.5" r="1.8" />
  </>,
  2,
);

export const ClockIcon = icon(
  <>
    <Circle cx="12" cy="12" r="9" />
    <Path d="M12 7v5l3 2" />
  </>,
);

export const WhatsAppIcon = icon(<Path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.5L3.5 20.5l1.5-4.4a8.5 8.5 0 1 1 15.5-4.6z" />);

export const SearchIcon = icon(
  <>
    <Circle cx="11" cy="11" r="7" />
    <Path d="M20 20l-3.5-3.5" />
  </>,
  2,
);

export const CartIcon = icon(
  <>
    <Path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2" />
    <Circle cx="9.5" cy="20" r="1.3" />
    <Circle cx="17" cy="20" r="1.3" />
  </>,
);

/** The wishlist; filled (`fill={color}`) for a saved product. */
export const HeartIcon = icon(
  <Path d="M12 20s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 8.8 5.3c1.4 0 2.5.6 3.2 1.7.7-1.1 1.8-1.7 3.2-1.7a4.3 4.3 0 0 1 4.3 4.3C19.5 15.4 12 20 12 20z" />,
);

export const PinIcon = icon(
  <>
    <Path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
    <Circle cx="12" cy="9.5" r="2.5" />
  </>,
);

export const CheckIcon = icon(<Path d="M5 12.5l4.5 4.5L19 7.5" />, 3);

export const StarIcon = icon(<Path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />);

export const PhoneIcon = icon(<Path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />);

export const PenIcon = icon(
  <>
    <Path d="M15.5 4.5l4 4L9 19l-5 1 1-5L15.5 4.5z" />
    <Path d="M13.5 6.5l4 4" />
  </>,
  1.6,
);

export const MarkerIcon = icon(
  <>
    <Path d="M14.5 3.5l6 6-9 9h-6v-6l9-9z" />
    <Path d="M11 7l6 6" />
    <Path d="M5.5 18.5L3 21" />
  </>,
  1.6,
);

export const PaperIcon = icon(
  <>
    <Path d="M6 3h9l4 4v14H6z" />
    <Path d="M15 3v4h4" />
    <Path d="M9 12h7M9 16h7" />
  </>,
  1.6,
);

export const EraserIcon = icon(
  <>
    <Path d="M7 20h13" />
    <Path d="M4.4 14.6l9.2-9.2a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L11 20H8.4l-4-4a1 1 0 0 1 0-1.4z" />
    <Path d="M9 10l5 5" />
  </>,
  1.6,
);

export const FolderIcon = icon(<Path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" />, 1.6);

export const PaletteIcon = icon(
  <>
    <Path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-1.3-1-1.7-1-2.7 0-1 .8-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z" />
    <Circle cx="7.5" cy="11" r="1.2" />
    <Circle cx="10" cy="7" r="1.2" />
    <Circle cx="15" cy="7.5" r="1.2" />
  </>,
  1.6,
);

export const ClipboardIcon = icon(
  <>
    <Path d="M9 3h6v3H9z" />
    <Path d="M7 4.5H5v16h14v-16h-2" />
    <Path d="M9 11h6M9 15h4" />
  </>,
  1.6,
);

export const UserIcon = icon(
  <>
    <Circle cx="12" cy="8" r="4" />
    <Path d="M4 21a8 8 0 0 1 16 0" />
  </>,
);

export const CashIcon = icon(
  <>
    <Rect x="2.5" y="6" width="19" height="12" rx="2" />
    <Circle cx="12" cy="12" r="2.8" />
    <Path d="M6 9.5v5M18 9.5v5" />
  </>,
);

export const TagIcon = icon(
  <>
    <Path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l9 9-8.7 8.7z" />
    <Circle cx="8" cy="8" r="1.5" />
  </>,
);

export const ArrowRightIcon = icon(<Path d="M5 12h14M13 6l6 6-6 6" />, 2.2);
export const ChevronDownIcon = icon(<Path d="M6 9l6 6 6-6" />, 2);
export const ChevronRightIcon = icon(<Path d="M9 6l6 6-6 6" />, 2);

// The product list's "Filters" button on phones (derived; not drawn in the mockup): two sliders.
export const FilterIcon = icon(
  <>
    <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <Circle cx="15" cy="7" r="2" />
    <Circle cx="9" cy="17" r="2" />
  </>,
  2,
);

// Menu toggle for the narrow header (derived; not drawn in the mockup).
export const MenuIcon = icon(<Path d="M4 7h16M4 12h16M4 17h16" />, 2);
export const CloseIcon = icon(<Path d="M6 6l12 12M18 6L6 18" />, 2);

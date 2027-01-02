// Written by pnpm --filter @jovi/tokens tokens from src/json. Do not edit.
import { phoneFont } from "./phone-font";

export const color = {
  "primitive": {
    "brand": {
      "25": "#F5F8FF",
      "50": "#EFF4FF",
      "100": "#D1E0FF",
      "200": "#B2CCFF",
      "300": "#84ADFF",
      "500": "#2970FF",
      "600": "#155EEF",
      "700": "#004EEB",
      "800": "#0040C1"
    },
    "sunny": {
      "400": "#FFC83D"
    },
    "chart-blue": {
      "50": "#E4EDFF",
      "100": "#CADCFF",
      "200": "#BBD2FC",
      "300": "#A3C2FB",
      "400": "#7AA6F5",
      "500": "#5086EE"
    },
    "gray": {
      "25": "#FBFAF8",
      "50": "#F7F6F3",
      "100": "#F1EFEA",
      "200": "#E6E3DC",
      "300": "#D6D2C9",
      "400": "#9A9FA8",
      "500": "#6F7682",
      "600": "#5A6270",
      "700": "#3B4350",
      "800": "#1B2B40",
      "900": "#0E1B2B"
    },
    "success": {
      "50": "#ECFDF3",
      "500": "#12A36E",
      "700": "#0B7A55"
    },
    "warning": {
      "50": "#FFFAEB",
      "500": "#D9822B",
      "700": "#B54708"
    },
    "error": {
      "50": "#FEF3F2",
      "500": "#D14343",
      "600": "#D92D20",
      "700": "#B42318"
    },
    "white": "#FFFFFF",
    "orange": {
      "600": "#C84F0A",
      "700": "#B84606"
    },
    "slate": {
      "600": "#5F6B7D",
      "700": "#566173"
    },
    "azure": {
      "600": "#1D63ED",
      "700": "#155EEF"
    },
    "purple": {
      "600": "#7A4BD8",
      "700": "#6D3FCB"
    },
    "teal": {
      "600": "#0A7A80",
      "700": "#0A7277"
    },
    "green": {
      "600": "#1B7F4B",
      "700": "#17713F"
    },
    "red": {
      "600": "#CC2B20",
      "700": "#C0261C"
    },
    "deep-blue": {
      "100": "#DCE5FF",
      "500": "#2E58E6",
      "600": "#2C56E4",
      "700": "#1D46D2",
      "800": "#1D3DC4"
    },
    "white-30": "#FFFFFF4D"
  },
  "semantic": {
    "text": {
      "primary": "#0E1B2B",
      "secondary": "#3B4350",
      "tertiary": "#5A6270",
      "quaternary": "#6F7682",
      "disabled": "#9A9FA8",
      "onAction": "#FFFFFF",
      "onMascot": "#0E1B2B",
      "link": "#155EEF",
      "placeholder": "#9A9FA8"
    },
    "bg": {
      "page": "#F7F6F3",
      "surface": "#FFFFFF",
      "card": "#FFFFFF",
      "hover": "#F7F6F3",
      "selected": "#F1EFEA",
      "brandSubtle": "#F5F8FF",
      "brandSelected": "#EFF4FF",
      "mascot": "#FFC83D"
    },
    "border": {
      "default": "#E6E3DC",
      "strong": "#D6D2C9",
      "brand": "#84ADFF",
      "focus": "#5086EE"
    },
    "action": {
      "primary": "#155EEF",
      "primaryHover": "#0040C1",
      "destructive": "#D92D20",
      "destructivePressed": "#B42318"
    },
    "focus": {
      "ring": "#155EEF3D"
    },
    "money": {
      "positive": "#0B7A55"
    },
    "status": {
      "success": "#0B7A55",
      "warning": "#B54708",
      "danger": "#B42318",
      "info": "#004EEB",
      "neutral": "#3B4350",
      "successBg": "#ECFDF3",
      "warningBg": "#FFFAEB",
      "dangerBg": "#FEF3F2",
      "infoBg": "#EFF4FF"
    },
    "fg": {
      "brand": "#155EEF",
      "icon": "#6F7682",
      "live": "#12A36E"
    },
    "chart": {
      "cardTint": "#E4EDFF",
      "kept": "#5086EE",
      "light": "#BBD2FC",
      "stripe": "#A3C2FB",
      "parts": "#D6D2C9",
      "none": "#F1EFEA",
      "busy2": "#CADCFF",
      "busy3": "#A3C2FB",
      "busy4": "#7AA6F5",
      "late": "#D9822B",
      "best": "#0040C1"
    },
    "step": {
      "needsTech": "#C84F0A",
      "needsTechText": "#B84606",
      "waiting": "#5F6B7D",
      "waitingText": "#566173",
      "accepted": "#1D63ED",
      "acceptedText": "#155EEF",
      "onTheWay": "#7A4BD8",
      "onTheWayText": "#6D3FCB",
      "arrived": "#0A7A80",
      "arrivedText": "#0A7277",
      "done": "#1B7F4B",
      "doneText": "#17713F",
      "late": "#CC2B20",
      "lateText": "#C0261C",
      "on": "#FFFFFF"
    },
    "day": {
      "from": "#2E58E6",
      "middle": "#2C56E4",
      "to": "#1D3DC4",
      "text": "#FFFFFF",
      "soft": "#DCE5FF",
      "track": "#FFFFFF4D",
      "action": "#FFFFFF",
      "actionText": "#1D46D2"
    }
  }
} as const;

export const radius = {
  "badge": 6,
  "control": 8,
  "card": 12,
  "sheet": 16,
  "phoneCard": 24,
  "full": 9999
} as const;

export const space = {
  "1": 4,
  "2": 8,
  "3": 12,
  "4": 16,
  "5": 20,
  "6": 24,
  "8": 32,
  "10": 40,
  "12": 48
} as const;

export const text = {
  "display": {
    "fontFamily": phoneFont,
    "fontSize": 36,
    "lineHeight": 44,
    "fontWeight": "600",
    "letterSpacing": -0.72
  },
  "heading1": {
    "fontFamily": phoneFont,
    "fontSize": 30,
    "lineHeight": 38,
    "fontWeight": "600",
    "letterSpacing": -0.6
  },
  "heading2": {
    "fontFamily": phoneFont,
    "fontSize": 24,
    "lineHeight": 32,
    "fontWeight": "600",
    "letterSpacing": -0.36
  },
  "title": {
    "fontFamily": phoneFont,
    "fontSize": 18,
    "lineHeight": 28,
    "fontWeight": "600"
  },
  "body": {
    "fontFamily": phoneFont,
    "fontSize": 16,
    "lineHeight": 24,
    "fontWeight": "400"
  },
  "bodySmall": {
    "fontFamily": phoneFont,
    "fontSize": 14,
    "lineHeight": 20,
    "fontWeight": "400"
  },
  "label": {
    "fontFamily": phoneFont,
    "fontSize": 14,
    "lineHeight": 20,
    "fontWeight": "600"
  },
  "caption": {
    "fontFamily": phoneFont,
    "fontSize": 12,
    "lineHeight": 18,
    "fontWeight": "500"
  },
  "largeTitle": {
    "fontFamily": phoneFont,
    "fontSize": 34,
    "lineHeight": 41,
    "fontWeight": "700",
    "letterSpacing": -0.68
  }
} as const;

export const font = {
  "sans": "-apple-system, BlinkMacSystemFont, \"Inter\", ui-sans-serif, system-ui, sans-serif"
} as const;

export const tokens = { color, radius, space, text, font } as const;

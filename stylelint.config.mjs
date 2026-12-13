export default {
  plugins: ["stylelint-declaration-strict-value"],
  rules: {
    "color-no-hex": true,
    "color-named": "never",
    "function-disallowed-list": ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"],
    "scale-unlimited/declaration-strict-value": [
      [
        "/color$/",
        "fill",
        "stroke",
        "background",
        "/^(margin|padding|gap|row-gap|column-gap|inset)/",
        "border-radius",
        "font-size",
        "transition-duration",
      ],
      { ignoreValues: ["0", "auto", "inherit", "transparent", "currentColor", "none", "100%"] },
    ],
    "declaration-property-value-disallowed-list": {
      "/.*/": ["/var\\(--(gray|yellow|red|green|blue|violet)-\\d+\\)/"],
    },
  },
};

import "react";

// Variables CSS dans `style`, pour les seules valeurs calculées.
declare module "react" {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}

/** A React Native component's props without Uniwind's class props: the app may not style with classes. */
export type NativeProps<Props> = {
  [Name in keyof Props as Name extends "className" | `${string}ClassName`
    ? never
    : Name]: Props[Name];
};

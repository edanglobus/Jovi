// The moves of a FormScroll on an iPhone: its button goes over the keyboard, and the field being typed in comes
// into view in one move. What scrolls keeps its size, so nothing else moves. Android makes the window smaller itself.
import { type ComponentRef, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  type ScrollView,
  TextInput,
  type View,
} from "react-native";

/** Between the field and what is under it; it also shows the line under the field. */
const GAP = 24;
/** Over a field that is above the page: its label. */
const LABEL = 40;
/** As the keyboard itself moves. */
const KEYBOARD_CURVE = Easing.bezier(0.38, 0.7, 0.125, 1);
const DURATION_MS = 250;
/** A scroll of an iPhone takes this long. */
const SCROLL_MS = 350;

/** Where to scroll so the field is in sight; null: it is. */
export function scrollToField(
  field: { top: number; bottom: number },
  page: { offset: number; height: number },
): number | null {
  const end = field.bottom + GAP;
  if (end > page.offset + page.height) return Math.max(0, end - page.height);
  return field.top < page.offset ? Math.max(0, field.top - LABEL) : null;
}

export function useSteadyForm({
  hasFooter,
  bottomInset,
  scroll,
}: {
  /** There is a button under what scrolls. */
  hasFooter: boolean;
  /** The home bar's room under the button; it goes under the keyboard. */
  bottomInset: number;
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  const underKeyboard = hasFooter ? bottomInset : 0;
  /** Null: it is closed. */
  const keyboardTop = useRef<number | null>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const [lift] = useState(() => new Animated.Value(0));
  /** What the keyboard covers, as room at the end of what scrolls. */
  const [room, setRoom] = useState(0);
  const page = useRef({
    covered: 0,
    room: 0,
    offset: 0,
    height: 0,
    contentHeight: 0,
    isDragged: false,
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const changeRoom = useCallback((next: number) => {
    page.current.room = next;
    setRoom(next);
  }, []);

  const showField = useCallback(() => {
    const { covered, height, offset } = page.current;
    const field = TextInput.State.currentlyFocusedInput();
    if (covered === 0 || !field || !content.current) return;
    field.measureLayout(
      content.current,
      (_x, top, _width, fieldHeight) => {
        const y = scrollToField(
          { top, bottom: top + fieldHeight },
          { offset, height: height - covered },
        );
        if (y !== null) scroll.current?.scrollTo({ y, animated: true });
      },
      // A field on another page.
      () => undefined,
    );
  }, [scroll]);

  /** The room goes only once nothing stands in it: the page would fall at once. */
  const giveRoomBack = useCallback(() => {
    const { contentHeight, height, offset, isDragged, room: old } = page.current;
    clearTimeout(timer.current);
    if (isDragged || old === 0) return;
    const end = Math.max(0, contentHeight - old - height);
    if (offset <= end) return changeRoom(0);
    scroll.current?.scrollTo({ y: end, animated: true });
    timer.current = setTimeout(() => changeRoom(0), SCROLL_MS);
  }, [scroll, changeRoom]);

  /** The button over the keyboard, and room under the form for what it covers. */
  const cover = useCallback(
    (duration: number) => {
      const top = keyboardTop.current;
      const covered =
        top === null ? 0 : Math.max(0, Dimensions.get("window").height - top - underKeyboard);
      page.current.covered = covered;
      Animated.timing(lift, {
        toValue: -covered,
        duration: duration || DURATION_MS,
        easing: KEYBOARD_CURVE,
        useNativeDriver: true,
      }).start();
      if (covered === 0) return giveRoomBack();
      clearTimeout(timer.current);
      // New room makes the content longer, and `onContentSizeChange` shows the field.
      if (page.current.room === covered) showField();
      else changeRoom(covered);
    },
    [underKeyboard, lift, giveRoomBack, showField, changeRoom],
  );

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    // The button came or went while the keyboard is up.
    if (keyboardTop.current !== null) cover(0);
    const listeners = [
      Keyboard.addListener("keyboardWillShow", ({ endCoordinates, duration }: KeyboardEvent) => {
        // With "Prefer Cross-Fade Transitions" an iPhone gives no place.
        keyboardTop.current = endCoordinates.height === 0 ? null : endCoordinates.screenY;
        cover(duration);
      }),
      Keyboard.addListener("keyboardWillHide", ({ duration }: KeyboardEvent) => {
        keyboardTop.current = null;
        cover(duration);
      }),
    ];
    return () => {
      for (const listener of listeners) listener.remove();
    };
  }, [cover]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    content,
    room,
    footerStyle: { transform: [{ translateY: lift }] },
    showField,
    scrollProps: {
      onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        page.current.offset = nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 16,
      onScrollBeginDrag: () => {
        page.current.isDragged = true;
      },
      onScrollEndDrag: () => {
        page.current.isDragged = false;
        if (page.current.covered === 0) giveRoomBack();
      },
      onLayout: ({ nativeEvent }: { nativeEvent: { layout: { height: number } } }) => {
        page.current.height = nativeEvent.layout.height;
        showField();
      },
      onContentSizeChange: (_width: number, height: number) => {
        page.current.contentHeight = height;
        showField();
      },
    },
  };
}

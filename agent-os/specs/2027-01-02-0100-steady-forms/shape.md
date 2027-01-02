# Forms that hold still on the iPhone (B1001)

Edan tested the new look on an iPhone in Dark (2027-01-02): the page jumps while filling in New job and while
adding parts in Close the job, the text in Customer email is cut, and the phone's clock is black on dark.
Asked for by Edan. Small and easy to undo, so no design round.

## What was wrong

- **Cut text.** An iPhone uses a field again after its page is gone, and `UITextField` keeps the letter spacing and
  line height of the field before it unless the new one says its own. Customer email had those of the big amount
- **Jump, keyboard.** A page with a fixed button became shorter with the keyboard. A field low on the page went
  behind the button, and the first letter pulled it back. Each keyboard (numbers, letters) has another height
- **Jump, New job.** With the first customer picked, the page got its button and was built again from nothing
- **Jump, parts.** Each new part hid the lines of the split above it until the API answered
- **Clock.** Apps built for iOS 27 can only set the clock's color per screen
  (`UIViewControllerBasedStatusBarAppearance`), and Expo's default turns that off

## What we do

- `PlainInput`: the one text field of React Native all others are made of. It says its spacing itself
- `FormScroll`: the page keeps its size. The button moves over the keyboard, and the field being typed in moves
  into view once, in one move. `SheetPage`, `FormPage` and `EditPage` use it
- The split keeps its last lines, lighter, until the new ones are here
- The clock's color is an option of the root stack; a blue or black page asks for white with `LightClock`

Not here: the new New job (it uses these parts), Android (its window gets smaller by itself), bottom sheets, and the button
over the keyboard with the phone's "Prefer Cross-Fade Transitions" on (the phone gives no place; as before).

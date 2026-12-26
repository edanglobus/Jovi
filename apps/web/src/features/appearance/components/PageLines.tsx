/** What stands on each small page: a title with its line, and two cards. */
export const PageLines = () => (
  <>
    <Lines />
    {["first", "second"].map((card) => (
      <span key={card} className="look-card">
        <Lines />
      </span>
    ))}
  </>
);

const Lines = () => (
  <>
    <i />
    <i />
  </>
);

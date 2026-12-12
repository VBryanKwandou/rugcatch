export function Logo({ size = 34, withWord = true }) {
  return (
    <span className="logo">
      <img src="/logo.svg" width={size} height={size} alt="" className="logo-mark" />
      {withWord && (
        <span className="logo-word">
          rug<span>catch</span>
        </span>
      )}
    </span>
  );
}

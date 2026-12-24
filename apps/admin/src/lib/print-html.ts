/** Opens the browser's print window for a page of its own; "Save as PDF" is one of its choices. */
export function printHtml(html: string): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.srcdoc = html;
  frame.onload = () => {
    const page = frame.contentWindow!;
    // The browser suggests the title of this page, not of the frame, as the file name.
    const title = document.title;
    document.title = frame.contentDocument?.title ?? title;
    page.onafterprint = () => {
      document.title = title;
      frame.remove();
    };
    page.focus();
    page.print();
  };
  document.body.append(frame);
}

/** "(512) 555-0100" for a US number, as saved otherwise. */
export const phoneText = (phone: string) => {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return us ? `(${us[1]}) ${us[2]}-${us[3]}` : phone;
};

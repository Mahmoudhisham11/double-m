// Configuration constants
export const CONFIG = {
  ADMIN_EMAILS: ['mostafabeso10@gmail.com', 'mahmoud'],
  DISCOUNT_PASSWORDS: {
    FULL_ACCESS: '229400',
    LIMITED_ACCESS: '2298605522',
    LIMITED_DISCOUNT_AMOUNT: 200
  },
  MAX_DISCOUNT_PERCENTAGE: 200,
  SEARCH_DEBOUNCE: 400,
  NOTIFICATION_DURATION: 3000
};

export const PERMISSIONS = {
  VIEW_PROFIT: (userName) => CONFIG.ADMIN_EMAILS.includes(userName),
  RETURN_PRODUCTS: (userName) => CONFIG.ADMIN_EMAILS.includes(userName),
  EDIT_PRICES: (userName) => CONFIG.ADMIN_EMAILS.includes(userName),
  MANAGE_OFFERS: (userName) => CONFIG.ADMIN_EMAILS.includes(userName),
  VIEW_TOP_EMPLOYEE: (userName) => CONFIG.ADMIN_EMAILS.includes(userName)
};





// أنواع الفروع
export const BRANCH_TYPES = [
  { value: "retail", label: "قطاعي" },
  { value: "wholesale", label: "جملة" },
  { value: "manufacturing", label: "تصنيع" },
];

export const getBranchTypeLabel = (value) =>
  BRANCH_TYPES.find((t) => t.value === value)?.label || "غير محدد";

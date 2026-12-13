# System test results (4 December 2026)

End-to-end test of the Lakoh Sport system on the local development setup: Next.js frontend, Express API on port 5000, MySQL 8.4 and Stripe in test mode. Each test case calls the same API that the store and the office use, in the order a real customer and office user would follow. Payments were made on the real Stripe Checkout page (sandbox) in headless Chrome with Stripe test cards.

**Result: 55 of 55 test cases passed.**

## Test setup

- Customer: the test account (customer 57). A new account was also registered and signed in for the authentication tests, then removed.
- Office user: the sales administrator account.
- Emails: sent to a local mail catcher on the test computer, so no real email left the machine. The catcher received the verification code, "Payment confirmed", "Order being prepared" and "has shipped" emails.
- Stripe test cards: 4242 4242 4242 4242 (paid) and 4000 0000 0000 0002 (declined).
- Product used: "Jesey Bola" (product 47). Pitch: "Football Field", 5 days ahead.

## Test cases

| ID | Module | Test case | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| TC-01 | Authentication | Register with valid details | 202, a 6-digit code is emailed | 202, verification email with a 6-digit code sent | Pass |
| TC-02 | Authentication | Verify sign-up with a wrong code | Rejected, account not created | 400 "That code isn't right. 4 tries left." | Pass |
| TC-03 | Authentication | Verify sign-up with the emailed code | 201, account created and signed in | 201 "Account created" | Pass |
| TC-04 | Authentication | Register again with the same email | 409, email already registered | 409 "Email is already registered. Sign in instead, or use Forgot password." | Pass |
| TC-05 | Authentication | Log in with the correct password | 200, token returned | 200 "Login successful" | Pass |
| TC-06 | Authentication | Log in with a wrong password | 401, invalid email or password | 401 "Invalid email or password" | Pass |
| TC-07 | Authentication | Open My Orders without signing in | 401, access denied | 401 "Authentication required" | Pass |
| TC-08 | Authentication | Use a customer token on an office endpoint | 401/403, access denied | 401 "Invalid admin token" | Pass |
| TC-09 | Product | Browse the product catalog | 200, active products listed | 200, 2 products | Pass |
| TC-10 | Product | Search the catalog by name | Only matching products returned | 200, 1 match(es) | Pass |
| TC-11 | Product | Open a product page | 200, product with sizes and stock | 200, "Jesey Bola", 4 variants | Pass |
| TC-12 | Product | Open a product that does not exist | 404 | 404 "Product not found" | Pass |
| TC-13 | Inventory | Office adds a product with stock per size | 201, product saved | 201, product saved with sizes M and L | Pass |
| TC-14 | Inventory | Office adds a product with no name and a negative price | 400, validation message | 400, "Validation failed" (name and price rejected) | Pass |
| TC-15 | Inventory | Office hides the product | Removed from the catalog, product page shows Not available | hide 200, in catalog: false, isActive false | Pass |
| TC-16 | Inventory | Office deletes the product | 200, product removed | 200 "Product deleted successfully" | Pass |
| TC-17 | Checkout | Delivery fee quote for a cart | 200, fee calculated by zone and weight | 200, Peninsular Malaysia zone, 600 g, fee RM8 | Pass |
| TC-18 | Checkout | Apply an expired promo code | Rejected with a message | 400 "This promo code has expired." | Pass |
| TC-19 | Checkout | Apply a valid promo code | Discount calculated | Promo created (201); check returned 200 with RM10 discount on RM100 | Pass |
| TC-20 | Checkout | Place an order with an invalid phone number | 400, validation message | 400 "Validation failed" | Pass |
| TC-21 | Checkout | Order more than the stock available | Rejected, stock unchanged | 409 "One or more items do not have enough stock in the selected size or color", stock 3 -> 3 | Pass |
| TC-22 | Checkout | Place an order with a promo code | 201, order created with discount and delivery fee | 201, order LS-20261204-000074: discount RM10, delivery RM8, total RM98 | Pass |
| TC-23 | Payment | Stock is reserved when the order is placed | Stock of size L reduced by 2 | stock 3 -> 1 | Pass |
| TC-24 | Payment | Start the Stripe payment for the order | 200, Stripe Checkout link | 200, checkout.stripe.com link | Pass |
| TC-25 | Payment | Pay with a declined test card (4000 0000 0000 0002) | Payment refused, order stays unpaid | Stripe showed "Your card was declined"; order stays UNPAID | Pass |
| TC-26 | Payment | Pay with a valid test card (4242 4242 4242 4242) | Order PAID, invoice issued, email sent | Returned to the store, order PAID and CONFIRMED, invoice issued, email "Payment confirmed" sent | Pass |
| TC-27 | Payment | Try to pay the same order again | 409, already paid | 409 "Order is already paid or unavailable for payment" | Pass |
| TC-28 | Payment | Download the invoice PDF | 200, PDF file | 200, PDF file (30 KB) | Pass |
| TC-29 | Order tracking | Office moves the paid order to Processing | 200, order status updated | 200 "Order moved to Processing", email: Lakoh Sport: Order being prepared · LS-20261204-000074 | Pass |
| TC-30 | Order tracking | Office moves the paid order to Ready to Ship | 200, order status updated | 200 "Order moved to Ready to Ship" | Pass |
| TC-31 | Order tracking | Office moves the paid order to Shipped with a tracking number | 200, order status updated | 200 "Order moved to Shipped", email: Your Lakoh Sport order LS-20261204-000074 has shipped | Pass |
| TC-32 | Order tracking | Customer reviews the order before it is received | Rejected, review not allowed yet | 400 "You can review your items once you've confirmed the order was received." | Pass |
| TC-33 | Order tracking | Customer confirms the order was received | 200, order DELIVERED | 200, COMPLETED/DELIVERED | Pass |
| TC-34 | Review | Rate a product 6 stars | 400, rating must be 1 to 5 | 400 "Choose 1 to 5 stars" | Pass |
| TC-35 | Review | Rate the received product 5 stars with a comment | Review saved and shown on the product page | 200, on product page: true | Pass |
| TC-36 | Review | Best reviews on the Home page | The 5-star review is listed | 200, average 5, 2 reviews, listed: true | Pass |
| TC-37 | Review | My Reviews in the profile | The review is listed | 200, 2 reviewed, 1 waiting | Pass |
| TC-38 | Review | Office hides the review | Removed from the product page | 200, still on product page: false | Pass |
| TC-39 | Order tracking | Customer cancels an unpaid order | Order CANCELLED, stock returned | 200, CANCELLED, stock 10 -> 10 | Pass |
| TC-40 | Booking | View the free time slots of the pitch | 200, slots for the day | 200, slots of the chosen day listed | Pass |
| TC-41 | Booking | Book the pitch for 2 hours | 201, slots held for 15 minutes | 201, 2 hours booked (RM600), slots held for 15 minutes | Pass |
| TC-42 | Booking | Book the same time slot again | 409, slot already taken | 409 "That time has just been booked. Please choose another slot." | Pass |
| TC-43 | Booking | Book 5 hours in one booking | 400, at most 4 hours | 400 "Too big: expected number to be <=4" | Pass |
| TC-44 | Booking | Pay the booking through Stripe | Booking paid and confirmed | Stripe payment completed, booking CONFIRMED and PAID | Pass |
| TC-45 | Booking | Cancel an unpaid booking | Booking cancelled, slots free again | 200, CANCELLED, held slots left 0 | Pass |
| TC-46 | Jersey design | Save a jersey design | 201, design saved with players | Preview uploaded (201), design saved (201) with 9 players | Pass |
| TC-47 | Jersey design | Share the design through a link | Link opens the design without signing in | link 200, open 200 | Pass |
| TC-48 | Jersey design | Turn off the share link | Old link no longer opens | off 200, open 404 | Pass |
| TC-49 | Communication | Customer starts a chat with the store | 201, message saved | 201, conversation started | Pass |
| TC-50 | Communication | Office replies to the chat | Customer sees an unread reply | Reply saved (201), customer has unread messages | Pass |
| TC-51 | Communication | In-app notifications | Order updates listed | 200, 20 notifications listed | Pass |
| TC-52 | Communication | Wishlist add and remove | Product added then removed | add 200, listed true, remove 200 | Pass |
| TC-53 | Report | Monthly sales report | 200, totals include the paid order | 200, totals, trend, best sellers, payment methods and low stock returned | Pass |
| TC-54 | Report | Download the sales report PDF | 200, PDF file | 200, PDF file (32 KB) | Pass |
| TC-55 | Report | Customer opens the sales report | 401/403, access denied | 401, access denied | Pass |

## Notes

- Stock is reserved when the order is placed (TC-23), not when it is paid. A cancelled order returns its stock (TC-39).
- After a successful payment the order moves to Confirmed by itself, so the office starts from Processing (TC-29).
- A hidden product stays reachable by its link, but the store page shows "Not available" and it is left out of the catalog (TC-15).
- Moving an order to "Ready to Ship" does not email the customer; Processing and Shipped do.
- After the test, the test orders (LS-20261204-000068 to -000075), pitch bookings, promo codes, chats, notifications and uploads were removed from the database, and the stock of "Jesey Bola" size L was restored to 9.

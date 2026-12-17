<div align="center">

<img src="Screenshots/readme-banner.png" alt="NovelNest — Your Next Chapter Begins Here" width="100%">

# 📚 NovelNest

### Your Next Chapter Begins Here.

**A modern, full-stack e-bookstore experience built for readers who love discovering their next favorite book.**

<br>

<a href="https://novelnest-store.netlify.app/">
  <img src="https://img.shields.io/badge/🌐_Live_Demo-Visit_NovelNest-8B5CF6?style=for-the-badge" alt="Live Demo">
</a>
<a href="https://github.com/Azeem-Toretto-1/NovelNest">
  <img src="https://img.shields.io/badge/GitHub-Source_Code-181717?style=for-the-badge&logo=github" alt="GitHub Repository">
</a>

<br><br>

![Status](https://img.shields.io/badge/Status-Live-brightgreen?style=flat-square)
![Responsive](https://img.shields.io/badge/Design-Fully_Responsive-blueviolet?style=flat-square)
![Frontend](https://img.shields.io/badge/Frontend-Vanilla_JavaScript-yellow?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-Supabase-3FCF8E?style=flat-square)
![Deployment](https://img.shields.io/badge/Deployment-Netlify-00C7B7?style=flat-square)

</div>

---

## ✨ About The Project

**NovelNest** is a responsive e-commerce bookstore designed to provide a smooth and engaging online book-shopping experience.

The platform combines a modern interface with essential e-commerce functionality, allowing users to explore books, discover new titles, manage their wishlist, add products to their cart, and place orders through a personalized account dashboard.

Built using **HTML5, CSS3, Vanilla JavaScript, and Supabase**, NovelNest demonstrates practical frontend development, backend integration, authentication, database management, and responsive UI development.

The project focuses on clean design, functional interactions, secure database access, and a seamless user experience across desktop and mobile devices.

---

## 📸 Project Showcase

### 🏠 Homepage

Explore a modern bookstore interface featuring curated books, featured collections, and an interactive catalog.

![NovelNest Homepage](Screenshots/01-homepage.png)

### 📚 Book Catalog

Browse the available collection and discover books through interactive catalog features.

![Book Catalog](Screenshots/02-book-catalog.png)

### 👁️ Quick View

View book details through an interactive quick-view experience before adding books to your cart.

![Quick View](Screenshots/03-quick-view.png)

### 🛒 Shopping Experience

Manage your cart and wishlist with interactive drawers, quantity controls, and shopping animations.

![Shopping Experience](Screenshots/04-shopping-experience.png)

### 💳 Checkout

Complete the checkout process with customer details, shipping information, and order summaries.

![Checkout](Screenshots/05-checkout.png)

### 👤 User Dashboard

Access a personalized dashboard to manage orders, view profile information, manage wishlist items, and update account settings.

![User Dashboard](Screenshots/06-user-dashboard.png)

### 📱 Mobile Experience

Designed to provide a consistent shopping experience across different screen sizes and real mobile devices.

![Mobile Responsive Design](Screenshots/07-mobile-responsive.png)

---

## 🚀 Key Features

### 🛍️ Shopping Experience

- Dynamic book catalog.
- Interactive book quick-view modal.
- Add-to-cart functionality.
- Wishlist management.
- Cart quantity controls.
- Stock-aware quantity limits.
- Dynamic subtotal, shipping, and total calculations.
- Animated add-to-cart interactions.
- Recently viewed books.
- Related book recommendations.

### 🔎 Discovery & Navigation

- Live search with autocomplete suggestions.
- Category-based filtering.
- Book sorting options.
- Featured books section.
- New books marquee.
- Interactive catalog navigation.

### 🔐 Authentication & User Management

- User registration and login.
- Email confirmation.
- Session persistence.
- Forgot password functionality.
- Password reset.
- Password change.
- Protected user dashboard.
- Guest cart and wishlist synchronization.

### 📦 Order Management

- Dynamic checkout form.
- Server-side order creation through Supabase RPC.
- Automatic price calculation.
- Stock validation and decrement.
- Order history.
- Detailed order information.
- Order status and payment status tracking.

### 👤 User Dashboard

- Dashboard overview.
- My Orders.
- Order Details modal.
- My Profile.
- My Wishlist.
- Account Settings.
- Password management.
- Responsive mobile navigation.

### 🎨 UI & Experience

- Fully responsive layout.
- Dark theme support.
- Interactive navigation.
- Floating authentication dock.
- Floating cart button.
- Animated cart and wishlist drawers.
- Toast notifications.
- Sound effects.
- Celebration confetti animation.
- Responsive testimonials section.

### 📩 Additional Features

- Newsletter subscription.
- Interactive book details page.
- Related books.
- Recently viewed books.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling, layouts and responsive design |
| Vanilla JavaScript | Interactive functionality and application logic |
| Supabase | Backend infrastructure |
| Supabase Auth | User authentication |
| PostgreSQL | Database management |
| Supabase Storage | Book cover storage |
| Supabase RLS | Database access control |
| Netlify | Website hosting and deployment |
| Git & GitHub | Version control and source management |

---

## 🏗️ Application Architecture

NovelNest uses a frontend-to-backend architecture powered by Supabase.

```text
                  ┌──────────────────────┐
                  │      User            │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │   NovelNest Frontend │
                  │  HTML / CSS / JS     │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │      Supabase        │
                  ├──────────────────────┤
                  │ Authentication       │
                  │ PostgreSQL Database  │
                  │ Row Level Security   │
                  │ Storage              │
                  │ Database Functions   │
                  └──────────────────────┘
```

### Database Components

The application uses Supabase tables for managing:

- User profiles
- Books
- Cart items
- Wishlist items
- Orders
- Order items
- Newsletter subscribers

Database access is controlled through Row Level Security (RLS) policies.

Order creation is handled through a database function to validate product prices, stock availability, and order information.

---

## ⚙️ Getting Started

Want to explore or run NovelNest locally?

Follow these steps.

### 1. Clone the Repository

```bash
git clone https://github.com/Azeem-Toretto-1/NovelNest.git
```

### 2. Navigate to the Project

```bash
cd NovelNest
```

### 3. Open the Project

Open the project folder in your preferred code editor.

### 4. Configure Supabase

Create a Supabase project and configure the required database tables, authentication settings, storage bucket, RLS policies, and database functions.

Add your Supabase project URL and public anon/publishable key to the appropriate frontend configuration file.

**Important:** Never expose your Supabase `service_role` key in frontend code.

### 5. Run Locally

Use the VS Code Live Server extension or another local static HTTP server to run the project.

---

## 🔒 Security Considerations

Security was an important part of the development process.

- Supabase Row Level Security enabled on application tables.
- User-specific access policies for private data.
- Protected dashboard access.
- Restricted client-side database operations.
- Server-side order validation through a Supabase database function.
- No service-role credentials exposed in frontend JavaScript.

---

## 🌐 Live Deployment

NovelNest is deployed using Netlify.

**Live Website:**  
https://novelnest-store.netlify.app/

**Source Code:**  
https://github.com/Azeem-Toretto-1/NovelNest

The frontend is hosted on Netlify, while Supabase provides the backend services.

---

## 🔮 Future Enhancements

Potential improvements for future releases:

- Online payment gateway integration.
- Advanced book recommendation system.
- Enhanced order tracking.
- Admin dashboard for inventory management.
- More advanced analytics.
- Additional accessibility improvements.

---

## 👨‍💻 Developer

<div align="center">

### Azeem Toretto

**Frontend Developer | JavaScript Developer**

Passionate about building interactive, responsive, and user-focused web experiences.

<br>

<a href="https://github.com/Azeem-Toretto-1">
  <img src="https://img.shields.io/badge/GitHub-Azeem--Toretto--1-181717?style=for-the-badge&logo=github" alt="GitHub">
</a>
<a href="https://www.youtube.com/@Azeem-Dev-51">
  <img src="https://img.shields.io/badge/YouTube-Azeem--Dev-red?style=for-the-badge&logo=youtube" alt="YouTube">
</a>
<a href="https://azeem-portfolio-ai.netlify.app/">
  <img src="https://img.shields.io/badge/Portfolio-Visit_My_Portfolio-8B5CF6?style=for-the-badge&logo=netlify" alt="Portfolio">
</a>

</div>

---

<div align="center">

### 📖 NovelNest — Your Next Chapter Begins Here.

**Built with ❤️, curiosity, and a passion for development.**

⭐ If you like this project, consider giving it a star!

</div>

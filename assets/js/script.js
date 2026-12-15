/*=============== SEARCH ===============*/
const searchButton = document.getElementById('search-button'),
      searchClose = document.getElementById('search-close'),
      searchContent = document.getElementById('search-content')

/* Search Show */
if(searchButton){
   searchButton.addEventListener('click', () =>{
      searchContent.classList.add('show-search')
   })
}

/* Search Hide */
if(searchClose){
   searchClose.addEventListener('click', () =>{
      searchContent.classList.remove('show-search')
   })
}

/*=============== LOGIN ===============*/
const loginButton = document.getElementById('login-button'),
      loginClose = document.getElementById('login-close'),
      loginContent = document.getElementById('login-content')

/* Login Show */
if(loginButton){
   loginButton.addEventListener('click', () =>{
      loginContent.classList.add('show-login')
   })
}

/* Login Hide */
if(loginClose){
   loginClose.addEventListener('click', () =>{
      loginContent.classList.remove('show-login')
   })
}

/*=============== ADD SHADOW HEADER ===============*/
const shadowHeader = () =>{
   const header = document.getElementById('header')
   // Add the .scroll-header class if the bottom scroll of the viewport is greater than 50
   this.scrollY >= 50 ? header.classList.add('shadow-header') 
                      : header.classList.remove('shadow-header')
}
window.addEventListener('scroll', shadowHeader)

/*=============== HOME SWIPER ===============*/
let swiperHome = new Swiper('.home_swiper', {
  loop: true,
  spaceBetween: -24,
  grabCursor: true,
  slidesPerView: "auto",
  centeredSlides: "auto",

  autoplay: {
    delay: 3000,
    disableOnInteraction: false,
  },

  breakpoints: {
    1220: {
        spaceBetween: -32,
    }
  }
});

/*=============== FEATURED SWIPER ===============*/
let swiperFeatured = new Swiper('.featured_swiper', {
  loop: true,
  spaceBetween: 16,
  grabCursor: true,
  slidesPerView: "auto",
  centeredSlides: "auto",

  navigation: {
    nextEl: '.swiper-button-next',
    prevEl: '.swiper-button-prev',
  },

  breakpoints: {
    1150: {
        slidesPerView: 4,
        centeredSlides: false,
    }
  }
});

/*=============== NEW SWIPER ===============*/
let swiperNew = new Swiper('.new_swiper', {
  loop: true,
  spaceBetween: 16,
  grabCursor: true,
  slidesPerView: "auto",

  breakpoints: {
    1150: {
        slidesPerView: 3,
    }
  }
});

/*=============== TESTIMONIAL SWIPER ===============*/
let swiperTestimonial = new Swiper('.testimonial_swiper', {
  loop: true,
  spaceBetween: 16,
  grabCursor: true,
  slidesPerView: "auto",
  centeredSlides: "auto",

  breakpoints: {
    1150: {
        slidesPerView: 3,
        centeredSlides: false,
    }
  }
});

/*=============== SHOW SCROLL UP ===============*/ 


/*=============== SCROLL SECTIONS ACTIVE LINK ===============*/


/*=============== DARK LIGHT THEME ===============*/ 


/*=============== SCROLL REVEAL ANIMATION ===============*/

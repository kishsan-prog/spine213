// --- 1. CONFIGURATION & INITIALIZATION ---
const SUPABASE_URL = "https://svjbkzhspdoljkkepwos.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN2amJremhzcGRvbGpra2Vwd29zIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg5MjA4MzAsImV4cCI6MjA4NDQ5NjgzMH0.2FghI4T31CMAVekvy5s4Prv8fI8noLV3QHrVNyCthkU";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const ADMIN_EMAIL = "your-actual-email@gmail.com"; 
let currentUser = null;
let allBooksData = [];
let currentBookId = null;
let userRatingForCurrentBook = 0;

// --- 2. AUTHENTICATION (GOOGLE & LOGOUT) ---
db.auth.onAuthStateChange((event, session) => {
    if (session) {
        currentUser = session.user;
        document.getElementById("authOverlay").style.display = "none";
        document.getElementById("appMain").style.display = "flex";
        document.getElementById("userDisplay").innerText = currentUser.email;
        if (currentUser.email === ADMIN_EMAIL) {
            document.getElementById("adminBadge").style.display = "block";
        }
        init();
    } else {
        currentUser = null;
        document.getElementById("authOverlay").style.display = "flex";
        document.getElementById("appMain").style.display = "none";
    }
});

document.getElementById("googleBtn").onclick = async () => {
    const { error } = await db.auth.signInWithOAuth({ 
        provider: 'google', 
        options: { redirectTo: window.location.origin } 
    });
    if (error) alert("Login Error: " + error.message);
};

document.getElementById("logoutBtn").onclick = async () => {
    await db.auth.signOut();
    localStorage.clear();
    sessionStorage.clear();
    // Hard refresh to clear all states
    window.location.replace(window.location.origin + window.location.pathname);
};

// --- 3. CORE LOGIC (LOADING & CALCULATING RATINGS) ---
async function init() {
    setupCategories();
    await loadBooks();
}

function setupCategories() {
    const cats = ["Biography", "Contemporary Fiction", "Cookbooks", "Early Readers", "Fantasy", "Historical Fiction", "History", "Horror", "Juvenile Fantasy", "Juvenile Fiction", "Juvenile Mystery", "Literary Fiction", "Memoir", "Middle Grade", "Mystery", "Philosophy", "Picture Books", "Psychology", "Romance", "Sci-Fi", "Science", "Self-Help", "Suspense", "Technology", "Thriller", "True Crime", "Young Adult (YA)"].sort();
    const filter = document.getElementById("categoryFilter");
    const select = document.getElementById("categorySelect");
    
    filter.innerHTML = '<option value="">All Categories</option>';
    select.innerHTML = '<option value="">Select Category</option>';
    
    cats.forEach(c => {
        filter.add(new Option(c, c));
        select.add(new Option(c, c));
    });
}

async function loadBooks() {
    if (!currentUser) return;

    // Fetch all books and all user interactions
    const { data: books } = await db.from("books").select("*").order("id", { ascending: false });
    const { data: allStats } = await db.from("user_books").select("*");
    
    allBooksData = (books || []).map(b => {
        const myStat = allStats?.find(s => s.book_id === b.id && s.user_id === currentUser.id);
        const bookRatings = allStats?.filter(s => s.book_id === b.id && s.rating > 0) || [];
        
        // Calculate the actual average rating for the homepage stars
        const avgRating = bookRatings.length > 0 
            ? (bookRatings.reduce((acc, curr) => acc + curr.rating, 0) / bookRatings.length).toFixed(1)
            : 0;

        return { 
            ...b, 
            myStatus: myStat?.status || 'none', 
            myRating: myStat?.rating || 0,
            avgRating: parseFloat(avgRating)
        };
    });
    renderBooks(allBooksData);
}

function renderBooks(data) {
    const container = document.getElementById("books");
    container.innerHTML = "";
    data.forEach(book => {
        const div = document.createElement("div");
        div.className = "book-card";
        
        // Generate Star HTML for homepage cards
        let starHTML = '';
        for (let i = 1; i <= 5; i++) {
            const starClass = i <= Math.round(book.avgRating) ? 'fa-solid' : 'fa-regular';
            starHTML += `<i class="${starClass} fa-star"></i>`;
        }

        div.innerHTML = `
            <img src="${book.thumbnail}"> 
            <div class="book-info">
                <h3>${book.title}</h3>
                <p>${book.author}</p>
                <div class="card-rating" style="color: #f1c40f; font-size: 0.85rem; margin-top: 5px;">
                    ${starHTML} <span style="color: #888; margin-left: 5px;">${book.avgRating}</span>
                </div>
            </div>`;
        div.onclick = () => openDetail(book);
        container.appendChild(div);
    });
}

// --- 4. MODALS & UI UPDATES ---
function openDetail(book) {
    currentBookId = book.id;
    userRatingForCurrentBook = book.myRating;
    document.getElementById("detailPage").style.display = "block";
    document.getElementById("detailImg").src = book.thumbnail;
    document.getElementById("detailTitle").innerText = book.title;
    document.getElementById("detailAuthorDisplay").innerText = book.author;
    document.getElementById("detailIsbnDisplay").innerText = book.isbn || "N/A";
    document.getElementById("detailDesc").innerText = book.description;
    document.getElementById("detailCat").innerText = book.category;
    document.getElementById("statusSelect").value = book.myStatus;
    updateDetailStars(userRatingForCurrentBook);
    
    const adminBtn = document.getElementById("adminDeleteBtn");
    adminBtn.style.display = (currentUser.email === ADMIN_EMAIL) ? "block" : "none";
}

function updateDetailStars(rating) {
    document.querySelectorAll(".star-rating i").forEach(s => {
        const val = parseInt(s.dataset.value);
        s.classList.toggle("fa-solid", val <= rating);
        s.classList.toggle("fa-regular", val > rating);
    });
}

// --- 5. SEARCH & FILTERING ---
function triggerSearch() {
    const term = document.getElementById("bookSearch").value.toLowerCase();
    const cat = document.getElementById("categoryFilter").value;
    const activeBtn = document.querySelector(".shelf-btn.active");
    const shelf = activeBtn ? activeBtn.dataset.shelf : "all";

    const filtered = allBooksData.filter(b => {
        const matchTerm = b.title.toLowerCase().includes(term) || b.author.toLowerCase().includes(term);
        const matchCat = !cat || b.category === cat;
        const matchShelf = shelf === "all" || b.myStatus === shelf;
        return matchTerm && matchCat && matchShelf;
    });
    renderBooks(filtered);
}

document.getElementById("bookSearch").oninput = triggerSearch;
document.getElementById("categoryFilter").onchange = triggerSearch;

// --- 6. USER ACTIONS (SAVE / RATE / DELETE) ---
document.getElementById("bookForm").onsubmit = async (e) => {
    e.preventDefault();
    let imageUrl = document.getElementById("thumbnailUrl").value;
    const file = document.getElementById("thumbnail").files[0];

    if (file) {
        const name = `${Date.now()}-${file.name}`;
        const { data: uploadData } = await db.storage.from("book-covers").upload(name, file);
        if (uploadData) {
            const { data } = db.storage.from("book-covers").getPublicUrl(name);
            imageUrl = data.publicUrl;
        }
    }

    const newBook = {
        title: document.getElementById("title").value,
        author: document.getElementById("author").value,
        isbn: document.getElementById("isbn").value,
        description: document.getElementById("description").value,
        category: document.getElementById("categorySelect").value,
        thumbnail: imageUrl || "https://via.placeholder.com/150"
    };

    const { error } = await db.from("books").insert([newBook]);
    if (!error) { 
        document.getElementById("bookModal").style.display = "none"; 
        document.getElementById("bookForm").reset();
        await loadBooks(); 
    }
};

document.querySelectorAll(".star-rating i").forEach(star => {
    star.onclick = async () => {
        let val = parseInt(star.dataset.value);
        // Toggle logic: If clicking the same star, reset to 0
        if (val === userRatingForCurrentBook) val = 0; 
        
        const { error } = await db.from("user_books").upsert({ 
            user_id: currentUser.id, 
            book_id: currentBookId, 
            rating: val 
        }, { onConflict: 'user_id, book_id' });
        
        if (!error) {
            userRatingForCurrentBook = val;
            updateDetailStars(val);
            await loadBooks(); // Reload to refresh global averages
        }
    };
});

document.getElementById("statusSelect").onchange = async (e) => {
    await db.from("user_books").upsert({ 
        user_id: currentUser.id, 
        book_id: currentBookId, 
        status: e.target.value 
    }, { onConflict: 'user_id, book_id' });
    await loadBooks();
};

// UI Triggers
document.getElementById("showFormBtn").onclick = () => document.getElementById("bookModal").style.display = "block";
document.getElementById("closeModal").onclick = () => document.getElementById("bookModal").style.display = "none";
document.getElementById("closeDetail").onclick = () => document.getElementById("detailPage").style.display = "none";

document.querySelectorAll(".shelf-btn").forEach(btn => {
    btn.onclick = () => {
        document.querySelectorAll(".shelf-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("currentShelfTitle").innerText = btn.innerText;
        triggerSearch();
    };
});

document.getElementById("adminDeleteBtn").onclick = async () => {
    if(confirm("Permanently delete this book?")) {
        const { error } = await db.from("books").delete().eq("id", currentBookId);
        if (!error) {
            document.getElementById("detailPage").style.display = "none";
            await loadBooks();
        }
    }
};
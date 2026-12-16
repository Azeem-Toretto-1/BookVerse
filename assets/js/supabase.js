// Supabase Configuration

const SUPABASE_URL = "https://xhcwzopvqscipwgmyizt.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vHz_IQT5Zx5hddLawrkowQ_eBR0UU_E";

const { createClient } = window.supabase;

const supabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

// Make client globally accessible
window.supabaseClient = supabaseClient;

console.log("Supabase Connected Successfully! 🚀");

// Test Supabase Database Connection
async function testDatabaseConnection() {
  const { data, error } = await supabaseClient
    .from("books")
    .select("*")
    .limit(5);

  if (error) {
    console.error("Database Error:", error.message);
    return;
  }

  console.log("Database Connected Successfully! ✅");
  console.log("Books Data:", data);
}

testDatabaseConnection();
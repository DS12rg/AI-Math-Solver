//make sure that DOM is loaded, only then run the code
window.addEventListener('DOMContentLoaded', () => {

    //functions to show or hide the login/signup 
    function showSignupForm() {
        const authSection = document.getElementById('auth-section');
        const signupSection = document.getElementById('signup-section');
        if (authSection) authSection.classList.add('hidden'); //hide login section
        if (signupSection) signupSection.classList.remove('hidden'); //show signup
    }

    function showLoginForm() {
        const signupSection = document.getElementById('signup-section');
        const authSection = document.getElementById('auth-section');
        if (signupSection) signupSection.classList.add('hidden'); //hide signup
        if (authSection) authSection.classList.remove('hidden'); //show login
    }

    //functions - global, for HTML buttons use
    window.showSignupForm = showSignupForm;
    window.showLoginForm = showLoginForm;

    //login function
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.removeEventListener('submit', handleLogin); // Remove of the old listener/ ensuring only one listener
        loginForm.addEventListener('submit', handleLogin);
    }
    
    function handleLogin(event) {
        event.preventDefault(); //prevent default 
    
        if (window.isLoggingIn) return;  // prevent multiple logins 
        window.isLoggingIn = true;
        setTimeout(() => { window.isLoggingIn = false; }, 2000);  // New login after 2 sec 
    
        const formData = new FormData(event.target);
    
        fetch('/login', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'success') {
                document.getElementById('auth-section').classList.add('hidden'); //hide auth section
                document.getElementById('main-section').classList.remove('hidden'); //show main section 
            } else {
                alert(data.message || 'Login failed. Please try again.');
            }
        })
        .catch(error => {
            console.error('Error during login:', error);
            alert('An error occurred while logging in. Please try again later.');
        });
    }
    
    //signup function
    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        const newSignupForm = signupForm.cloneNode(true);  // remove old listeners 
        signupForm.replaceWith(newSignupForm);  // replace with a clean copy 
    
        newSignupForm.addEventListener('submit', handleSignup);
    }
    
    function handleSignup(event) {
        event.preventDefault(); //prevent form subm 
    
        if (window.isSigningUp) return;  // no duplicate subm 
        window.isSigningUp = true;
        setTimeout(() => { window.isSigningUp = false; }, 2000);  // Retry after 2 sec 
    
        const formData = new FormData(event.target);
    
        fetch('/signup', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            alert(data.message || 'Signup was successful.');
    
            if (data.status === 'success') showLoginForm(); //to login section 
        })
        .catch(error => {
            console.error('Error during signup:', error);
            alert('An error occurred while signing up.');
        });
    }
    

    // Problem functionalty
    const problemForm = document.getElementById('problemForm');
    if (problemForm) {
        const newProblemForm = problemForm.cloneNode(true);  // Remove old listeners 
        problemForm.replaceWith(newProblemForm);  // New copy (clean)
    
        newProblemForm.addEventListener('submit', handleProblemSubmit);
    }
    
    function handleProblemSubmit(event) {
        event.preventDefault();
    
        if (window.isSubmitting) return;  // prevent multiple subm
        window.isSubmitting = true;
        setTimeout(() => { window.isSubmitting = false; }, 2000);  // re submit after 2 sec 
    
        const loadingSpinner = document.getElementById('loadingSpinner');
        if (loadingSpinner) loadingSpinner.classList.remove('hidden');
    
        const formdata = new FormData(event.target);
        const problem = formdata.get('problem')?.trim();
    
        if (!problem) {
            alert('Please enter a math problem or upload an image.');
            if (loadingSpinner) loadingSpinner.classList.add('hidden');
            return;
        }
    
        submitProblem(problem);
    }
    
    // Submitting problem to backend
    function submitProblem(problem) {
        console.log("Submitting problem:", problem);
    
        fetch('/submit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ problem: problem }),
        })
            .then(response => {
                console.log("Response received:", response);
                if (!response.ok) {
                    throw new Error('Network response was not ok');
                }
                return response.json();
            })
            .then(data => {
                console.log("Data received from server:", data);
    
                const loadingSpinner = document.getElementById('loadingSpinner');
                if (loadingSpinner) loadingSpinner.classList.add('hidden');
    
                if (data.error) {
                    alert(data.error);
                } else {
                    const problemStatementContainer = document.getElementById('problemStatementContainer');
                    const problemStatement = document.getElementById('problemStatement');
                    const result = document.getElementById('result');
    
                    if (problemStatementContainer && problemStatement) {
                        problemStatement.textContent = problem;
                        problemStatementContainer.classList.remove('hidden');
                    }
    
                    if (result) {
                        result.style.display = 'block';
                        document.getElementById('answer').textContent = data.answer;
                        document.getElementById('numerical_solution').textContent = data.numerical_solution;
                        document.getElementById('text_explanation').textContent = data.text_explanation;
                    }

                const newProblemButton = document.getElementById('newProblemButton');
                if (newProblemButton) newProblemButton.classList.remove('hidden');

                if (data.repeat_count && data.repeat_count > 1) {
                    alert(`This question has been submitted ${data.repeat_count} times before.`);
                }
            }
        })
        .catch(error => {
            console.error('Error during submission:', error);
            alert('An error occurred while processing the request.');
            const loadingSpinner = document.getElementById('loadingSpinner');
            if (loadingSpinner) loadingSpinner.classList.add('hidden');
        });
    }

    // Image upload functionality
    const uploadButton = document.getElementById('uploadButton');
    if (uploadButton) {
        uploadButton.removeEventListener('click', handleImageUpload); // remove old listener 
        uploadButton.addEventListener('click', handleImageUpload); //clean copy 
    }
    
    function handleImageUpload() {
        const fileInput = document.getElementById('imageUpload');
        if (!fileInput) return;
    
        const file = fileInput.files[0];
        if (!file) {
            alert('Please select an image to upload.');
            return;
        }
    
        if (window.isUploading) return;  // prevent multiple clicks
        window.isUploading = true;
        setTimeout(() => { window.isUploading = false; }, 3000);  // New upload after 3 sec 
    
        const formData = new FormData();
        formData.append('image', file);
    
        fetch('/upload_image', {
            method: 'POST',
            body: formData,
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                alert(data.error);
            } else {
                const problemInput = document.getElementById('problem');
                if (problemInput) problemInput.value = data.response;
    
                // automatically sends the problem (submit)
                submitProblem(data.response);
            }
        })
        .catch(error => {
            console.error('Error during image upload:', error);
            alert('An error occurred while processing the image.');
        });
    }
    


    // specific feedback functionality 
    const showAnswerButton = document.getElementById('show-answer');
    if (showAnswerButton) {
        showAnswerButton.addEventListener('click', () => {
            document.getElementById('answer-div').classList.remove('hidden');
            document.getElementById('numerical-solution-div').classList.add('hidden');
            document.getElementById('explanation-div').classList.add('hidden');
        });
    }

    const showNumericalSolutionButton = document.getElementById('show-numerical-solution');
    if (showNumericalSolutionButton) {
        showNumericalSolutionButton.addEventListener('click', () => {
            document.getElementById('answer-div').classList.add('hidden');
            document.getElementById('numerical-solution-div').classList.remove('hidden');
            document.getElementById('explanation-div').classList.add('hidden');
        });
    }

    const showExplanationButton = document.getElementById('show-explanation');
    if (showExplanationButton) {
        showExplanationButton.addEventListener('click', () => {
            document.getElementById('answer-div').classList.add('hidden');
            document.getElementById('numerical-solution-div').classList.add('hidden');
            document.getElementById('explanation-div').classList.remove('hidden');
        });
    }

    // "New Problem" button functionality
    const newProblemButton = document.getElementById('newProblemButton');
if (newProblemButton) {
    newProblemButton.addEventListener('click', function () {
        // clear the problem field 
        const problemInput = document.getElementById('problem');
        if (problemInput) problemInput.value = '';

        // hide the results and clear 
        const result = document.getElementById('result');
        if (result) {
            result.style.display = 'none';
            const answer = document.getElementById('answer');
            const numericalSolution = document.getElementById('numerical_solution');
            const textExplanation = document.getElementById('text_explanation');

            if (answer) answer.textContent = '';
            if (numericalSolution) numericalSolution.textContent = '';
            if (textExplanation) textExplanation.textContent = '';
        }

        // hide the problem conatiner if exists 
        const problemStatementContainer = document.getElementById('problemStatementContainer');
        if (problemStatementContainer) problemStatementContainer.classList.add('hidden');

        // show the problem form
        const problemForm = document.getElementById('problemForm');
        if (problemForm) problemForm.classList.remove('hidden');

        // ensuring the sections ar hidden 
        const answerDiv = document.getElementById('answer-div');
        const numericalSolutionDiv = document.getElementById('numerical-solution-div');
        const explanationDiv = document.getElementById('explanation-div');

        if (answerDiv) answerDiv.classList.add('hidden');
        if (numericalSolutionDiv) numericalSolutionDiv.classList.add('hidden');
        if (explanationDiv) explanationDiv.classList.add('hidden');

        // hide new problem button 
        newProblemButton.classList.add('hidden');
    });
}


const navHistoryButton = document.getElementById('nav-history');
let isHistoryVisible = false; // track history visibility 

if (navHistoryButton) {
    navHistoryButton.addEventListener('click', function () {
        const historySection = document.getElementById('history');
        const historyContainer = document.getElementById('historyContainer');

        if (isHistoryVisible) {
            console.log("Hiding history section"); // debug log 
            historySection.classList.add('hidden'); // hide section 
            isHistoryVisible = false;
            return;
        }

        console.log("Fetching and displaying history"); // debug log
        fetch('/history', {
            method: 'GET',
        })
            .then(response => {
                console.log('Response from /history:', response); // debug log
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                return response.json();
            })
            .then(data => {
                console.log('History data received:', data); // debug log
                if (historyContainer) {
                    historyContainer.innerHTML = ''; // Clear history 
                    data.forEach(item => {
                        const entry = document.createElement('div');
                        entry.classList.add('history-entry');
                        entry.innerHTML = `
                            <p><strong>Problem:</strong> ${item.problem_text}</p>
                            <p><strong>Answer:</strong> ${item.answer}</p>
                            <p><strong>Solution:</strong> ${item.numerical_solution}</p>
                            <p><strong>Explanation:</strong> ${item.explanation}</p>
                            <hr>
                        `;
                        historyContainer.appendChild(entry);
                    });
                }
                historySection.classList.remove('hidden'); // show section 
                isHistoryVisible = true; // viibilty state updated 
            })
            .catch(error => {
                console.error('Error fetching history:', error);
            });
    });
}


    // logout funct
    const logoutButton = document.getElementById('logoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', function() {
            fetch('/logout', {
                method: 'POST',
            })
            .then(() => {
                window.location.reload();
            });
        });
    }

    // naviagtio 
    function showLoginForm() {
        const authSection = document.getElementById('auth-section');
        const signupSection = document.getElementById('signup-section');
        if (authSection) authSection.classList.remove('hidden');
        if (signupSection) signupSection.classList.add('hidden');
    }
});
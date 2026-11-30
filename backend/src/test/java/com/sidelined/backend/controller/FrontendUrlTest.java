package com.sidelined.backend.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

// The allowed CORS origin comes from app.frontend-url. SecurityTest covers the default.
@SpringBootTest(properties = "app.frontend-url=https://sidelined.example")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FrontendUrlTest {

    @Autowired private MockMvc mvc;

    @Test
    void theConfiguredFrontend_isAllowed() throws Exception {
        mvc.perform(get("/teams").header(HttpHeaders.ORIGIN, "https://sidelined.example"))
            .andExpect(status().isOk())
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://sidelined.example"));
    }

    @Test
    void theLocalDefault_isNoLongerAllowed() throws Exception {
        mvc.perform(get("/teams").header(HttpHeaders.ORIGIN, "http://localhost:5173"))
            .andExpect(status().isForbidden());
    }
}

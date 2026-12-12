package com.attendly;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class AttendlyApplication {

    public static void main(String[] args) {
        SpringApplication.run(AttendlyApplication.class, args);
    }
}
